package com.jaldishop.backend.identity.application.service;

import com.jaldishop.backend.identity.application.command.RequestEmailChangeCommand;
import com.jaldishop.backend.identity.application.port.EmailChangeMail;
import com.jaldishop.backend.identity.application.port.EmailChangeRepository;
import com.jaldishop.backend.identity.domain.enums.UserStatus;
import com.jaldishop.backend.identity.domain.model.User;
import com.jaldishop.backend.identity.domain.repository.UserRepository;
import com.jaldishop.backend.identity.infrastructure.security.OpaqueTokenCodec;
import com.jaldishop.backend.shared.exception.BusinessRuleException;
import com.jaldishop.backend.shared.exception.ConflictException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RequestEmailChangeServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-30T15:00:00Z");

    @Mock
    private UserRepository userRepository;
    @Mock
    private EmailChangeRepository emailChangeRepository;
    @Mock
    private EmailChangeMail emailChangeMail;
    @Mock
    private PasswordEncoder passwordEncoder;

    private final OpaqueTokenCodec tokens = new OpaqueTokenCodec();

    @Test
    void rejectsInvalidCurrentPasswordWithBusinessRuleException() {
        var service = new RequestEmailChangeService(
                userRepository, emailChangeRepository, emailChangeMail, passwordEncoder, tokens,
                Clock.fixed(NOW, ZoneOffset.UTC)
        );
        UUID userId = UUID.randomUUID();
        User user = buildUser(userId, "actual@jaldishop.pe");
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrong-pass", "hashed")).thenReturn(false);

        assertThatThrownBy(() -> service.execute(
                new RequestEmailChangeCommand(userId, "wrong-pass", "nuevo@jaldishop.pe", null)
        ))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("contraseña");

        verifyNoInteractions(emailChangeRepository, emailChangeMail);
    }

    @Test
    void rejectsDuplicateEmailWithConflictException() {
        var service = new RequestEmailChangeService(
                userRepository, emailChangeRepository, emailChangeMail, passwordEncoder, tokens,
                Clock.fixed(NOW, ZoneOffset.UTC)
        );
        UUID userId = UUID.randomUUID();
        User user = buildUser(userId, "actual@jaldishop.pe");
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("secret123", "hashed")).thenReturn(true);
        when(userRepository.existsByEmail("usado@jaldishop.pe")).thenReturn(true);

        assertThatThrownBy(() -> service.execute(
                new RequestEmailChangeCommand(userId, "secret123", "  USADO@JALDISHOP.PE ", null)
        ))
                .isInstanceOf(ConflictException.class);

        verifyNoInteractions(emailChangeRepository, emailChangeMail);
    }

    @Test
    void storesHashedTokenAndSendsConfirmationMail() {
        var service = new RequestEmailChangeService(
                userRepository, emailChangeRepository, emailChangeMail, passwordEncoder, tokens,
                Clock.fixed(NOW, ZoneOffset.UTC)
        );
        UUID userId = UUID.randomUUID();
        User user = buildUser(userId, "actual@jaldishop.pe");
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("secret123", "hashed")).thenReturn(true);
        when(userRepository.existsByEmail("nuevo@jaldishop.pe")).thenReturn(false);

        String pending = service.execute(
                new RequestEmailChangeCommand(userId, "secret123", "  Nuevo@Jaldishop.pe ", "https://jaldishop.pe")
        );

        assertThat(pending).isEqualTo("nuevo@jaldishop.pe");
        verify(emailChangeRepository).replaceToken(
                eq(userId),
                eq("nuevo@jaldishop.pe"),
                any(String.class),
                eq(NOW.plusSeconds(3600)),
                eq(NOW)
        );
        verify(emailChangeMail).sendConfirmation(
                eq("nuevo@jaldishop.pe"),
                eq("Ana"),
                any(String.class),
                eq(NOW.plusSeconds(3600)),
                eq("https://jaldishop.pe")
        );
    }

    private User buildUser(UUID id, String email) {
        return new User(id, "Ana", "Lopez", email, "hashed", UserStatus.ACTIVE, "999999999", NOW, NOW, Set.of(), false, true, NOW);
    }
}
