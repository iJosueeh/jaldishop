package com.jaldishop.backend.identity.application.port;

import java.time.Instant;

public interface EmailVerificationMail {
    void sendVerification(String recipientEmail, String recipientName, String token, Instant expiresAt);

    default void sendVerification(String recipientEmail, String recipientName, String token, Instant expiresAt, String origin) {
        sendVerification(recipientEmail, recipientName, token, expiresAt);
    }
}
