package com.jaldishop.backend.identity.application.service;

import com.jaldishop.backend.identity.application.command.ConfirmEmailChangeCommand;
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
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ConfirmEmailChangeServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-30T15:00:00Z");

    @Mock
    private EmailChangeRepository emailChangeRepository;
    @Mock
    private UserRepository userRepository;

    private final OpaqueTokenCodec tokens = new OpaqueTokenCodec();

    @Test
    void rejectsMalformedTokenBeforeTouchingDatabase() {
        TransactionTemplate tx = mock(TransactionTemplate.class);
        var service = new ConfirmEmailChangeService(
                emailChangeRepository, userRepository, tokens, tx, Clock.fixed(NOW, ZoneOffset.UTC)
        );

        assertThatThrownBy(() -> service.execute(new ConfirmEmailChangeCommand("not-a-valid-token")))
                .isInstanceOf(BusinessRuleException.class);

        verify(emailChangeRepository, never()).findByTokenHash(any());
    }

    @Test
    void rejectsExpiredOrConsumedToken() {
        TransactionTemplate tx = immediateTransactionTemplate();
        var service = new ConfirmEmailChangeService(
                emailChangeRepository, userRepository, tokens, tx, Clock.fixed(NOW, ZoneOffset.UTC)
        );
        String rawToken = tokens.generate();
        String hash = tokens.hash(rawToken);
        UUID userId = UUID.randomUUID();
        User user = new User(userId, "Ana", "Lopez", "old@jaldishop.pe", "hashed", UserStatus.ACTIVE, null, NOW, NOW, Set.of(), false, true, NOW);

        when(emailChangeRepository.findByTokenHash(hash)).thenReturn(
                Optional.of(new EmailChangeRepository.PendingEmailChange(userId, "new@jaldishop.pe", NOW.minusSeconds(1), NOW.minusSeconds(3601)))
        );
        when(emailChangeRepository.lockById(userId)).thenReturn(Optional.of(user));
        when(emailChangeRepository.consume(userId, hash, NOW)).thenReturn(false);

        assertThatThrownBy(() -> service.execute(new ConfirmEmailChangeCommand(rawToken)))
                .isInstanceOf(BusinessRuleException.class);

        verify(emailChangeRepository, never()).applyEmailChange(any(), any(), any());
    }

    @Test
    void rejectsConcurrentEmailCollisionWithConflict() {
        TransactionTemplate tx = immediateTransactionTemplate();
        var service = new ConfirmEmailChangeService(
                emailChangeRepository, userRepository, tokens, tx, Clock.fixed(NOW, ZoneOffset.UTC)
        );
        String rawToken = tokens.generate();
        String hash = tokens.hash(rawToken);
        UUID userId = UUID.randomUUID();
        User user = new User(userId, "Ana", "Lopez", "old@jaldishop.pe", "hashed", UserStatus.ACTIVE, null, NOW, NOW, Set.of(), false, true, NOW);

        when(emailChangeRepository.findByTokenHash(hash)).thenReturn(
                Optional.of(new EmailChangeRepository.PendingEmailChange(userId, "taken@jaldishop.pe", NOW.plusSeconds(1800), NOW))
        );
        when(emailChangeRepository.lockById(userId)).thenReturn(Optional.of(user));
        when(emailChangeRepository.consume(userId, hash, NOW)).thenReturn(true);
        when(userRepository.existsByEmail("taken@jaldishop.pe")).thenReturn(true);

        assertThatThrownBy(() -> service.execute(new ConfirmEmailChangeCommand(rawToken)))
                .isInstanceOf(ConflictException.class);

        verify(emailChangeRepository, never()).applyEmailChange(any(), any(), any());
    }

    @Test
    void consumesTokenAndAppliesEmailChangeWithCredentialsRotation() {
        TransactionTemplate tx = immediateTransactionTemplate();
        var service = new ConfirmEmailChangeService(
                emailChangeRepository, userRepository, tokens, tx, Clock.fixed(NOW, ZoneOffset.UTC)
        );
        String rawToken = tokens.generate();
        String hash = tokens.hash(rawToken);
        UUID userId = UUID.randomUUID();
        User user = new User(userId, "Ana", "Lopez", "old@jaldishop.pe", "hashed", UserStatus.ACTIVE, null, NOW, NOW, Set.of(), false, true, NOW);

        when(emailChangeRepository.findByTokenHash(hash)).thenReturn(
                Optional.of(new EmailChangeRepository.PendingEmailChange(userId, "new@jaldishop.pe", NOW.plusSeconds(1800), NOW))
        );
        when(emailChangeRepository.lockById(userId)).thenReturn(Optional.of(user));
        when(emailChangeRepository.consume(userId, hash, NOW)).thenReturn(true);
        when(userRepository.existsByEmail("new@jaldishop.pe")).thenReturn(false);

        service.execute(new ConfirmEmailChangeCommand(rawToken));

        verify(emailChangeRepository).applyEmailChange(userId, "new@jaldishop.pe", NOW);
    }

    private TransactionTemplate immediateTransactionTemplate() {
        TransactionTemplate tx = mock(TransactionTemplate.class);
        doAnswer(inv -> {
            @SuppressWarnings("unchecked")
            Consumer<TransactionStatus> action = inv.getArgument(0);
            action.accept(mock(TransactionStatus.class));
            return null;
        }).when(tx).executeWithoutResult(any());
        return tx;
    }
}
