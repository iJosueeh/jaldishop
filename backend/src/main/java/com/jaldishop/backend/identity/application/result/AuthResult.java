package com.jaldishop.backend.identity.application.result;

import java.util.Set;
import java.util.UUID;

public record AuthResult(
   String token,
   UUID userId,
   String email,
   String fullName,
   Set<String> roles,
   boolean emailVerified
) {
    public AuthResult(String token, UUID userId, String email, String fullName, Set<String> roles) {
        this(token, userId, email, fullName, roles, true);
    }
}
