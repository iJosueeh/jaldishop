package com.jaldishop.backend.identity.infrastructure.mail;

import com.jaldishop.backend.identity.application.port.EmailChangeMail;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.HtmlUtils;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Component
public class ConfiguredEmailChangeMail implements EmailChangeMail {

    private final String mode;
    private final Path mailbox;
    private final RestClient provider;
    private final String from;
    private final URI confirmBaseUri;
    private final URI merchantConfirmBaseUri;
    private final Set<String> allowedHosts;

    public ConfiguredEmailChangeMail(Environment env) {
        this.mode = env.getProperty("app.password-reset.mail.mode", "disabled");
        this.mailbox = Path.of(env.getProperty("app.email-change.mail.local-directory", ".local/email-change-mail"));
        this.from = env.getProperty("app.password-reset.mail.from", "");

        MailDeliverySupport.validateMailMode(mode, env, "Modo de correo de cambio de email inválido.");

        String rawUrlBase = env.getProperty("app.email-change.mail.confirm-url-base", "");
        String rawMerchantUrlBase = env.getProperty("app.email-change.mail.merchant-confirm-url-base", "");
        Set<String> parsedAllowedHosts = MailDeliverySupport.parseAllowedHosts(
                env.getProperty("app.password-reset.mail.allowed-hosts", "")
        );
        this.allowedHosts = parsedAllowedHosts;

        if ("resend".equals(mode)) {
            if (!env.getProperty("app.password-reset.mail.real-delivery-enabled", Boolean.class, false)) {
                throw new IllegalStateException("La entrega real de correo requiere habilitación explícita.");
            }
            String apiKey = MailDeliverySupport.required(env, "app.password-reset.mail.api-key");
            if (from.isBlank() || from.contains("\r") || from.contains("\n")) {
                throw new IllegalStateException("Remitente de cambio de correo requerido.");
            }
            if (rawUrlBase.isBlank()) {
                throw new IllegalStateException("Falta configuración de URL: app.email-change.mail.confirm-url-base");
            }
            if (parsedAllowedHosts.isEmpty()) {
                throw new IllegalStateException("La entrega real de correo requiere hosts autorizados.");
            }
            this.confirmBaseUri = MailDeliverySupport.validateCallbackUrl(
                    rawUrlBase, "/confirm-email-change", true, parsedAllowedHosts, "cambio de correo"
            );
            this.merchantConfirmBaseUri = rawMerchantUrlBase.isBlank()
                    ? this.confirmBaseUri
                    : MailDeliverySupport.validateCallbackUrl(
                            rawMerchantUrlBase, "/auth/confirm-email-change", true, parsedAllowedHosts, "cambio de correo"
                    );
            this.provider = MailDeliverySupport.createResendClient(apiKey);
        } else {
            this.confirmBaseUri = rawUrlBase.isBlank()
                    ? URI.create("http://localhost:3000/confirm-email-change")
                    : MailDeliverySupport.validateCallbackUrl(
                            rawUrlBase, "/confirm-email-change", false, parsedAllowedHosts, "cambio de correo"
                    );
            this.merchantConfirmBaseUri = rawMerchantUrlBase.isBlank()
                    ? URI.create("http://localhost:4200/auth/confirm-email-change")
                    : MailDeliverySupport.validateCallbackUrl(
                            rawMerchantUrlBase, "/auth/confirm-email-change", false, parsedAllowedHosts, "cambio de correo"
                    );
            this.provider = null;
        }
    }

    record MailPayload(String from, List<String> to, String subject, String html, String text) {
        @Override
        public String toString() {
            return "EmailChangeMail[REDACTED]";
        }
    }

    @Override
    public void sendConfirmation(String newEmail, String recipientName, String token, Instant expiresAt, String origin) {
        if ("disabled".equals(mode)) {
            return;
        }
        if (newEmail == null || newEmail.contains("\r") || newEmail.contains("\n")) {
            throw new IllegalArgumentException("Destinatario inválido.");
        }

        URI selectedBaseUri = resolveBaseUri(origin);
        URI confirmUri = UriComponentsBuilder.fromUri(selectedBaseUri)
                .replaceQueryParam("token", token)
                .build(true)
                .toUri();
        String confirmLink = confirmUri.toASCIIString();
        String safeName = (recipientName == null || recipientName.isBlank()) ? "usuario" : recipientName.trim();

        String plainText = buildPlainText(safeName, confirmLink, expiresAt);
        String htmlBody = buildHtml(safeName, confirmLink);

        if ("local".equals(mode)) {
            String rawMessage = "To: " + newEmail + "\n"
                    + "Subject: Confirma tu nuevo correo en JaldiShop\n"
                    + "Content-Type: text/html; charset=UTF-8\n\n"
                    + htmlBody + "\n\n<!-- PLAIN TEXT FALLBACK:\n" + plainText + "\n-->";
            MailDeliverySupport.writeLocalMail(mailbox, rawMessage);
            return;
        }

        MailDeliverySupport.sendViaResend(
                provider,
                new MailPayload(from, List.of(newEmail), "Confirma tu nuevo correo en JaldiShop", htmlBody, plainText),
                "El proveedor no aceptó el correo de confirmación.",
                "No se pudo enviar el correo de confirmación."
        );
    }

    URI resolveBaseUri(String origin) {
        if (origin == null || origin.isBlank()) {
            return confirmBaseUri;
        }
        URI originUri;
        try {
            originUri = URI.create(origin.trim());
        } catch (IllegalArgumentException ex) {
            return confirmBaseUri;
        }
        String host = originUri.getHost();
        if (host == null || host.isBlank()) {
            return confirmBaseUri;
        }
        if ("resend".equals(mode) && !MailDeliverySupport.isHostAuthorized(host.toLowerCase(Locale.ROOT), allowedHosts)) {
            return confirmBaseUri;
        }
        if (isSameOrigin(originUri, merchantConfirmBaseUri)) {
            return merchantConfirmBaseUri;
        }
        return confirmBaseUri;
    }

    private static boolean isSameOrigin(URI a, URI b) {
        if (a == null || b == null || a.getHost() == null || b.getHost() == null) {
            return false;
        }
        if (!a.getHost().equalsIgnoreCase(b.getHost())) {
            return false;
        }
        if (a.getScheme() != null && b.getScheme() != null && !a.getScheme().equalsIgnoreCase(b.getScheme())) {
            return false;
        }
        return effectivePort(a) == effectivePort(b);
    }

    private static int effectivePort(URI uri) {
        if (uri.getPort() != -1) {
            return uri.getPort();
        }
        return "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
    }

    private String buildPlainText(String name, String confirmLink, Instant expiresAt) {
        return "Hola " + name + ",\n\n"
                + "Recibimos una solicitud para cambiar el correo electrónico de tu cuenta en JaldiShop.\n"
                + "Para confirmar este cambio, ingresa al siguiente enlace:\n\n"
                + confirmLink + "\n\n"
                + "Este enlace es de uso único y vencerá en 60 minutos (a las " + expiresAt + ").\n\n"
                + "Si no solicitaste este cambio, ignora este mensaje; tu correo actual no será modificado.\n";
    }

    private String buildHtml(String name, String confirmLink) {
        String escapedName = HtmlUtils.htmlEscape(name);
        String escapedLink = HtmlUtils.htmlEscape(confirmLink);
        return """
                <!DOCTYPE html>
                <html lang="es">
                <body style="font-family: sans-serif; color: #1f2937; line-height: 1.5;">
                  <h2>Confirma tu nuevo correo en JaldiShop</h2>
                  <p>Hola %s,</p>
                  <p>Recibimos una solicitud para actualizar el correo electrónico de tu cuenta.</p>
                  <p><a href="%s" style="display:inline-block;padding:12px 20px;background:#111827;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Confirmar nuevo correo</a></p>
                  <p>Este enlace es de uso único y vence en 60 minutos.</p>
                  <p>Si no realizaste esta solicitud, puedes ignorar este correo de forma segura.</p>
                </body>
                </html>
                """.formatted(escapedName, escapedLink);
    }
}
