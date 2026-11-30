package com.jaldishop.backend.identity.application.service;

import com.jaldishop.backend.identity.application.command.RequestEmailChangeCommand;
import com.jaldishop.backend.identity.application.port.EmailChangeMail;
import com.jaldishop.backend.identity.application.port.EmailChangeRepository;
import com.jaldishop.backend.identity.domain.model.User;
import com.jaldishop.backend.identity.domain.repository.UserRepository;
import com.jaldishop.backend.identity.infrastructure.security.OpaqueTokenCodec;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

@Service
public class RequestEmailChangeService {

    static final Duration TOKEN_TTL = Duration.ofMinutes(60);

    private final UserRepository userRepository;
    private final EmailChangeRepository emailChangeRepository;
    private final EmailChangeMail emailChangeMail;
    private final PasswordEncoder passwordEncoder;
    private final OpaqueTokenCodec tokens;
    private final Clock clock;

    public RequestEmailChangeService(
            UserRepository userRepository,
            EmailChangeRepository emailChangeRepository,
            EmailChangeMail emailChangeMail,
            PasswordEncoder passwordEncoder,
            OpaqueTokenCodec tokens,
            @Qualifier("passwordRecoveryClock") Clock clock
    ) {
        this.userRepository = userRepository;
        this.emailChangeRepository = emailChangeRepository;
        this.emailChangeMail = emailChangeMail;
        this.passwordEncoder = passwordEncoder;
        this.tokens = tokens;
        this.clock = clock;
    }

    @Transactional
    public String execute(RequestEmailChangeCommand command) {
        User user = userRepository.findById(command.userId())
                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado."));

        if (!passwordEncoder.matches(command.currentPassword(), user.getPassword())) {
            throw new BusinessRuleException("INVALID_CURRENT_PASSWORD", "La contraseña actual es incorrecta.");
        }

        String normalizedEmail = command.newEmail().trim().toLowerCase(Locale.ROOT);
        if (normalizedEmail.equalsIgnoreCase(user.getEmail())) {
            throw new BusinessRuleException("SAME_EMAIL", "El nuevo correo debe ser diferente al correo actual.");
        }

        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new ConflictException("EMAIL_ALREADY_IN_USE", "Este correo electrónico no está disponible.");
        }

        Instant now = clock.instant();
        Instant expiresAt = now.plus(TOKEN_TTL);
        String rawToken = tokens.generate();
        String tokenHash = tokens.hash(rawToken);

        emailChangeRepository.replaceToken(user.getId(), normalizedEmail, tokenHash, expiresAt, now);
        emailChangeMail.sendConfirmation(normalizedEmail, user.getFirstName(), rawToken, expiresAt, command.origin());

        return normalizedEmail;
    }
}
