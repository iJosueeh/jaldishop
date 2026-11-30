package com.jaldishop.backend.identity.application.service;

import com.jaldishop.backend.identity.application.command.ConfirmEmailChangeCommand;
import com.jaldishop.backend.identity.application.port.EmailChangeRepository;
import com.jaldishop.backend.identity.domain.repository.UserRepository;
import com.jaldishop.backend.identity.infrastructure.security.OpaqueTokenCodec;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import com.jaldishop.backend.shared.exception.ConflictException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;

@Service
public class ConfirmEmailChangeService {

    private final EmailChangeRepository emailChangeRepository;
    private final UserRepository userRepository;
    private final OpaqueTokenCodec tokens;
    private final TransactionTemplate transaction;
    private final Clock clock;

    public ConfirmEmailChangeService(
            EmailChangeRepository emailChangeRepository,
            UserRepository userRepository,
            OpaqueTokenCodec tokens,
            TransactionTemplate transaction,
            @Qualifier("passwordRecoveryClock") Clock clock
    ) {
        this.emailChangeRepository = emailChangeRepository;
        this.userRepository = userRepository;
        this.tokens = tokens;
        this.transaction = transaction;
        this.clock = clock;
    }

    public void execute(ConfirmEmailChangeCommand command) {
        String token = command.token() != null ? command.token().trim() : null;
        if (!tokens.isValidFormat(token)) {
            throw invalidToken();
        }
        String hash = tokens.hash(token);
        transaction.executeWithoutResult(status -> {
            var pending = emailChangeRepository.findByTokenHash(hash)
                    .orElseThrow(ConfirmEmailChangeService::invalidToken);
            var user = emailChangeRepository.lockById(pending.userId())
                    .orElseThrow(ConfirmEmailChangeService::invalidToken);
            Instant now = clock.instant();
            if (!user.canAuthenticate() || !emailChangeRepository.consume(pending.userId(), hash, now)) {
                throw invalidToken();
            }
            if (userRepository.existsByEmail(pending.pendingEmail())) {
                throw new ConflictException("EMAIL_ALREADY_IN_USE", "Este correo electrónico no está disponible.");
            }
            emailChangeRepository.applyEmailChange(pending.userId(), pending.pendingEmail(), now);
        });
    }

    private static BusinessRuleException invalidToken() {
        return new BusinessRuleException(
                "INVALID_EMAIL_CHANGE_TOKEN",
                "El enlace de cambio de correo no es válido o ha vencido."
        );
    }
}
