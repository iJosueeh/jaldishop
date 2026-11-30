package com.jaldishop.backend.identity.application.port;

import com.jaldishop.backend.identity.domain.model.User;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface EmailChangeRepository {

    record PendingEmailChange(UUID userId, String pendingEmail, Instant expiresAt, Instant createdAt) {
    }

    Optional<String> findPendingEmail(UUID userId, Instant now);

    Optional<PendingEmailChange> findByUserId(UUID userId);

    Optional<PendingEmailChange> findByTokenHash(String tokenHash);

    Optional<User> lockById(UUID id);

    void replaceToken(UUID userId, String pendingEmail, String tokenHash, Instant expiresAt, Instant createdAt);

    boolean consume(UUID userId, String tokenHash, Instant now);

    void deleteByUserId(UUID userId);

    void applyEmailChange(UUID userId, String newEmail, Instant now);
}
