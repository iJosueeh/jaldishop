package com.jaldishop.backend.identity.application.command;

import java.util.UUID;

public record RequestEmailChangeCommand(
        UUID userId,
        String currentPassword,
        String newEmail,
        String origin
) {
}
