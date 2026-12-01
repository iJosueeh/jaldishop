package com.jaldishop.backend.claimsbook.infrastructure.mail;

import com.jaldishop.backend.claimsbook.application.port.ClaimsBookMail;
import com.jaldishop.backend.claimsbook.domain.model.ClaimRecord;
import com.jaldishop.backend.claimsbook.domain.service.BusinessDaysCalculator;
import com.jaldishop.backend.claimsbook.infrastructure.config.ClaimsBookConfig;
import com.jaldishop.backend.identity.infrastructure.mail.MailDeliverySupport;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.HtmlUtils;

import java.nio.file.Path;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

@Component
public class ConfiguredClaimsBookMail implements ClaimsBookMail {

    private static final DateTimeFormatter LIMA_DATE_TIME =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm", Locale.forLanguageTag("es-PE"))
                    .withZone(BusinessDaysCalculator.LIMA_ZONE);
    private static final DateTimeFormatter DATE_FORMATTER =
            DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.forLanguageTag("es-PE"));

    private final String mode;
    private final Path mailbox;
    private final RestClient provider;
    private final String from;
    private final String internalEmail;

    public ConfiguredClaimsBookMail(Environment env, ClaimsBookConfig.ClaimsBookProperties properties) {
        this.mode = env.getProperty("app.password-reset.mail.mode", "disabled");
        this.mailbox = Path.of(env.getProperty("app.claims-book.mail.local-directory", ".local/claims-book-mail"));
        this.from = env.getProperty("app.password-reset.mail.from", "no-reply@jaldishop.com");
        this.internalEmail = properties.getInternalNotificationEmail();

        MailDeliverySupport.validateMailMode(mode, env, "Modo de correo de Libro de Reclamaciones inválido.");

        if ("resend".equals(mode)) {
            if (!env.getProperty("app.password-reset.mail.real-delivery-enabled", Boolean.class, false)) {
                throw new IllegalStateException("La entrega real de correo requiere habilitación explícita.");
            }
            String apiKey = MailDeliverySupport.required(env, "app.password-reset.mail.api-key");
            if (from.isBlank() || from.contains("\r") || from.contains("\n")) {
                throw new IllegalStateException("Remitente de correo requerido.");
            }
            this.provider = MailDeliverySupport.createResendClient(apiKey);
        } else {
            this.provider = null;
        }
    }

    record MailPayload(String from, List<String> to, String subject, String html, String text) {
        @Override
        public String toString() {
            return "ClaimsBookMail[REDACTED]";
        }
    }

    @Override
    public void sendConsumerConfirmation(ClaimRecord claim) {
        String subject = "Constancia Libro de Reclamaciones - " + sanitizeHeader(claim.getClaimCode());
        String html = buildConsumerConfirmationHtml(claim);
        String text = buildConsumerConfirmationText(claim);
        deliver(claim.getEmail(), subject, html, text);
    }

    @Override
    public void sendInternalNotification(ClaimRecord claim) {
        if (internalEmail == null || internalEmail.isBlank()) {
            return;
        }
        String subject = "[Libro de Reclamaciones] Nuevo " + claim.getClaimType() + " " + sanitizeHeader(claim.getClaimCode());
        String html = "<p>Se registró un nuevo <strong>" + HtmlUtils.htmlEscape(claim.getClaimType().name())
                + "</strong> con código <strong>" + HtmlUtils.htmlEscape(claim.getClaimCode()) + "</strong>.</p>"
                + "<p>Fecha límite legal (15 días hábiles): <strong>"
                + HtmlUtils.htmlEscape(DATE_FORMATTER.format(claim.getMaxResponseDate())) + "</strong></p>"
                + "<p>Consumidor: " + HtmlUtils.htmlEscape(claim.getFullName())
                + " (" + HtmlUtils.htmlEscape(claim.getDocumentType().name()) + " "
                + HtmlUtils.htmlEscape(claim.getDocumentNumber()) + ")</p>";
        String text = "Nuevo registro en Libro de Reclamaciones: " + claim.getClaimCode()
                + "\nTipo: " + claim.getClaimType()
                + "\nFecha límite legal: " + DATE_FORMATTER.format(claim.getMaxResponseDate())
                + "\nConsumidor: " + claim.getFullName();
        deliver(internalEmail, subject, html, text);
    }

    @Override
    public void sendOfficialResponse(ClaimRecord claim) {
        String subject = "Respuesta Oficial a tu Reclamación - " + sanitizeHeader(claim.getClaimCode());
        String escapedCode = HtmlUtils.htmlEscape(claim.getClaimCode());
        String escapedName = HtmlUtils.htmlEscape(claim.getFullName());
        String escapedResponse = HtmlUtils.htmlEscape(claim.getOfficialResponse() == null ? "" : claim.getOfficialResponse())
                .replace("\n", "<br/>");
        String html = "<div style=\"font-family:sans-serif;max-width:600px;margin:0 auto;color:#1c1917\">"
                + "<h2 style=\"color:#005141\">Libro de Reclamaciones Virtual — JaldiShop</h2>"
                + "<p>Estimado(a) <strong>" + escapedName + "</strong>,</p>"
                + "<p>Damos respuesta oficial a su hoja de reclamación <strong>" + escapedCode + "</strong> "
                + "(conforme a la Ley N° 29571 y D.S. 011-2011-PCM):</p>"
                + "<div style=\"background:#faf7f2;border:1px solid #d6d3d1;border-radius:12px;padding:16px;margin:16px 0\">"
                + escapedResponse
                + "</div>"
                + "<p style=\"font-size:12px;color:#57534e\">Estado actual: <strong>"
                + HtmlUtils.htmlEscape(claim.getStatus().name()) + "</strong></p>"
                + "</div>";
        String text = "JaldiShop - Libro de Reclamaciones Virtual\n"
                + "Código: " + claim.getClaimCode() + "\n"
                + "Estado: " + claim.getStatus() + "\n\n"
                + "Respuesta oficial:\n" + (claim.getOfficialResponse() == null ? "" : claim.getOfficialResponse());
        deliver(claim.getEmail(), subject, html, text);
    }

    private void deliver(String recipientEmail, String subject, String html, String text) {
        if ("disabled".equals(mode)) {
            return;
        }
        if (recipientEmail == null || recipientEmail.isBlank() || recipientEmail.contains("\r") || recipientEmail.contains("\n")) {
            throw new IllegalArgumentException("Destinatario inválido.");
        }
        String cleanSubject = sanitizeHeader(subject);
        if ("local".equals(mode)) {
            String raw = "From: " + from + "\r\n"
                    + "To: " + recipientEmail + "\r\n"
                    + "Subject: " + cleanSubject + "\r\n\r\n"
                    + text + "\r\n";
            MailDeliverySupport.writeLocalMail(mailbox, raw);
            return;
        }
        MailDeliverySupport.sendViaResend(
                provider,
                new MailPayload(from, List.of(recipientEmail), cleanSubject, html, text),
                "El proveedor de correo rechazó el mensaje de Libro de Reclamaciones.",
                "No se pudo enviar el correo de Libro de Reclamaciones."
        );
    }

    private String buildConsumerConfirmationHtml(ClaimRecord claim) {
        return "<div style=\"font-family:sans-serif;max-width:600px;margin:0 auto;color:#1c1917\">"
                + "<h2 style=\"color:#005141\">Constancia de Hoja de Reclamación Virtual</h2>"
                + "<p>Estimado(a) <strong>" + HtmlUtils.htmlEscape(claim.getFullName()) + "</strong>,</p>"
                + "<p>Confirmamos el registro de su <strong>" + HtmlUtils.htmlEscape(claim.getClaimType().name())
                + "</strong> conforme a la Ley N° 29571 y D.S. 011-2011-PCM.</p>"
                + "<ul>"
                + "<li><strong>Código Único:</strong> " + HtmlUtils.htmlEscape(claim.getClaimCode()) + "</li>"
                + "<li><strong>Fecha de registro (Lima):</strong> " + HtmlUtils.htmlEscape(LIMA_DATE_TIME.format(claim.getSubmittedAt())) + "</li>"
                + "<li><strong>Plazo máximo de respuesta (15 días hábiles):</strong> " + HtmlUtils.htmlEscape(DATE_FORMATTER.format(claim.getMaxResponseDate())) + "</li>"
                + "<li><strong>Bien contratado:</strong> " + HtmlUtils.htmlEscape(claim.getGoodType().name()) + " — " + HtmlUtils.htmlEscape(claim.getGoodDescription()) + "</li>"
                + "</ul>"
                + "<p style=\"font-size:12px;color:#57534e\">Puede consultar el estado de su reclamación en nuestro portal web con su código y número de documento.</p>"
                + "</div>";
    }

    private String buildConsumerConfirmationText(ClaimRecord claim) {
        return "Constancia de Hoja de Reclamación Virtual - JaldiShop\n"
                + "Código Único: " + claim.getClaimCode() + "\n"
                + "Tipo: " + claim.getClaimType() + "\n"
                + "Fecha de registro (Lima): " + LIMA_DATE_TIME.format(claim.getSubmittedAt()) + "\n"
                + "Fecha límite legal (15 días hábiles): " + DATE_FORMATTER.format(claim.getMaxResponseDate()) + "\n"
                + "Detalle: " + claim.getClaimDetail();
    }

    private static String sanitizeHeader(String value) {
        return value == null ? "" : value.replace("\r", "").replace("\n", "").trim();
    }
}
