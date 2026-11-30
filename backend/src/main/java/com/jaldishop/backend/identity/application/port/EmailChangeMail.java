package com.jaldishop.backend.identity.application.port;

import java.time.Instant;

public interface EmailChangeMail {

    void sendConfirmation(String newEmail, String recipientName, String token, Instant expiresAt, String origin);
}
