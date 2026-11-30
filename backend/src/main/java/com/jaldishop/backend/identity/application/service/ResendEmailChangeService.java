package com.jaldishop.backend.identity.application.service;

import com.jaldishop.backend.identity.application.port.EmailChangeMail;
import com.jaldishop.backend.identity.application.port.EmailChangeRepository;
import com.jaldishop.backend.identity.domain.model.User;
import com.jaldishop.backend.identity.domain.repository.UserRepository;
import com.jaldishop.backend.identity.infrastructure.security.OpaqueTokenCodec;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import com.jaldishop.backend.shared.security.ratelimit.RateLimitExceeded;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Service
public class ResendEmailChangeService {

    static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);

    private final UserRepository userRepository;
    private final EmailChangeRepository emailChangeRepository;
    private final EmailChangeMail emailChangeMail;
    private final OpaqueTokenCodec tokens;
    private final Clock clock;

    public ResendEmailChangeService(
            UserRepository userRepository,
            EmailChangeRepository emailChangeRepository,
            EmailChangeMail emailChangeMail,
            OpaqueTokenCodec tokens,
            @Qualifier("passwordRecoveryClock") Clock clock
    ) {
        this.userRepository = userRepository;
        this.emailChangeRepository = emailChangeRepository;
        this.emailChangeMail = emailChangeMail;
        this.tokens = tokens;
        this.clock = clock;
    }

    @Transactional
    public String execute(UUID userId, String origin) {
        Instant now = clock.instant();
        var pending = emailChangeRepository.findByUserId(userId)
                .filter(p -> p.expiresAt().isAfter(now))
                .orElseThrow(() -> new BusinessRuleException(
                        "NO_PENDING_EMAIL_CHANGE",
                        "No tienes un cambio de correo pendiente vigente."
                ));

        Instant cooldownUntil = pending.createdAt().plus(RESEND_COOLDOWN);
        if (cooldownUntil.isAfter(now)) {
            long retryAfter = Math.max(1L, Duration.between(now, cooldownUntil).toSeconds());
            throw new RateLimitExceeded(retryAfter);
        }

        if (userRepository.existsByEmail(pending.pendingEmail())) {
            throw new ConflictException("EMAIL_ALREADY_IN_USE", "Este correo electrónico no está disponible.");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado."));

        Instant expiresAt = now.plus(RequestEmailChangeService.TOKEN_TTL);
        String rawToken = tokens.generate();
        String tokenHash = tokens.hash(rawToken);

        emailChangeRepository.replaceToken(userId, pending.pendingEmail(), tokenHash, expiresAt, now);
        emailChangeMail.sendConfirmation(pending.pendingEmail(), user.getFirstName(), rawToken, expiresAt, origin);

        return pending.pendingEmail();
    }
}
