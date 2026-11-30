package com.jaldishop.backend.identity.infrastructure.persistence.adapter;

import com.jaldishop.backend.identity.application.port.EmailChangeRepository;
import com.jaldishop.backend.identity.domain.model.User;
import com.jaldishop.backend.identity.domain.repository.UserRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Repository
public class EmailChangeJdbcAdapter implements EmailChangeRepository {

    private final JdbcClient jdbc;
    private final UserRepository users;

    public EmailChangeJdbcAdapter(JdbcClient jdbc, UserRepository users) {
        this.jdbc = jdbc;
        this.users = users;
    }

    @Override
    public Optional<String> findPendingEmail(UUID userId, Instant now) {
        return jdbc.sql("""
                SELECT pending_email
                FROM email_change_tokens
                WHERE user_id = :id AND expires_at > :now
                """)
                .param("id", userId)
                .param("now", Timestamp.from(now))
                .query(String.class)
                .optional();
    }

    @Override
    public Optional<PendingEmailChange> findByUserId(UUID userId) {
        return jdbc.sql("""
                SELECT user_id, pending_email, expires_at, created_at
                FROM email_change_tokens
                WHERE user_id = :id
                """)
                .param("id", userId)
                .query((rs, rowNum) -> new PendingEmailChange(
                        rs.getObject("user_id", UUID.class),
                        rs.getString("pending_email"),
                        rs.getTimestamp("expires_at").toInstant(),
                        rs.getTimestamp("created_at").toInstant()
                ))
                .optional();
    }

    @Override
    public Optional<PendingEmailChange> findByTokenHash(String tokenHash) {
        return jdbc.sql("""
                SELECT user_id, pending_email, expires_at, created_at
                FROM email_change_tokens
                WHERE token_hash = :hash
                """)
                .param("hash", tokenHash)
                .query((rs, rowNum) -> new PendingEmailChange(
                        rs.getObject("user_id", UUID.class),
                        rs.getString("pending_email"),
                        rs.getTimestamp("expires_at").toInstant(),
                        rs.getTimestamp("created_at").toInstant()
                ))
                .optional();
    }

    @Override
    public Optional<User> lockById(UUID id) {
        jdbc.sql("SET LOCAL lock_timeout = '3000ms'").update();
        return jdbc.sql("SELECT id FROM users WHERE id = :id FOR UPDATE")
                .param("id", id)
                .query(UUID.class)
                .optional()
                .flatMap(users::findById);
    }

    @Override
    public void replaceToken(UUID userId, String pendingEmail, String tokenHash, Instant expiresAt, Instant createdAt) {
        jdbc.sql("""
                INSERT INTO email_change_tokens(user_id, pending_email, token_hash, expires_at, created_at)
                VALUES (:id, :email, :hash, :expires, :created)
                ON CONFLICT (user_id) DO UPDATE SET
                    pending_email = EXCLUDED.pending_email,
                    token_hash = EXCLUDED.token_hash,
                    expires_at = EXCLUDED.expires_at,
                    created_at = EXCLUDED.created_at
                """)
                .param("id", userId)
                .param("email", pendingEmail)
                .param("hash", tokenHash)
                .param("expires", Timestamp.from(expiresAt))
                .param("created", Timestamp.from(createdAt))
                .update();
    }

    @Override
    public boolean consume(UUID userId, String tokenHash, Instant now) {
        return jdbc.sql("""
                DELETE FROM email_change_tokens
                WHERE user_id = :id AND token_hash = :hash AND expires_at > :now
                """)
                .param("id", userId)
                .param("hash", tokenHash)
                .param("now", Timestamp.from(now))
                .update() == 1;
    }

    @Override
    public void deleteByUserId(UUID userId) {
        jdbc.sql("DELETE FROM email_change_tokens WHERE user_id = :id")
                .param("id", userId)
                .update();
    }

    @Override
    public void applyEmailChange(UUID userId, String newEmail, Instant now) {
        int updated = jdbc.sql("""
                UPDATE users
                SET email = :email,
                    email_verified = TRUE,
                    email_verified_at = :verifiedAt,
                    credentials_version = credentials_version + 1,
                    updated_at = :updatedAt
                WHERE id = :id
                """)
                .param("email", newEmail)
                .param("verifiedAt", Timestamp.from(now))
                .param("updatedAt", Timestamp.from(now))
                .param("id", userId)
                .update();
        if (updated != 1) {
            throw new IllegalStateException("No se pudo actualizar el correo del usuario.");
        }
    }
}
