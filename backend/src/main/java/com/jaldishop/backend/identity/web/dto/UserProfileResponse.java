package com.jaldishop.backend.identity.web.dto;

import com.jaldishop.backend.identity.domain.model.User;
import com.jaldishop.backend.identity.domain.enums.UserStatus;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

public record UserProfileResponse(
   UUID id,
   String email,
   String firstName,
   String lastName,
   String phone,
   UserStatus status,
   Set<String> roles,
   Instant createdAt,
   UUID ownedStoreId,
   boolean emailVerified,
   String pendingEmail
) {
    public UserProfileResponse(
            UUID id,
            String email,
            String firstName,
            String lastName,
            String phone,
            UserStatus status,
            Set<String> roles,
            Instant createdAt,
            UUID ownedStoreId
    ) {
        this(id, email, firstName, lastName, phone, status, roles, createdAt, ownedStoreId, false, null);
    }

    public UserProfileResponse(
            UUID id,
            String email,
            String firstName,
            String lastName,
            String phone,
            UserStatus status,
            Set<String> roles,
            Instant createdAt,
            UUID ownedStoreId,
            boolean emailVerified
    ) {
        this(id, email, firstName, lastName, phone, status, roles, createdAt, ownedStoreId, emailVerified, null);
    }

    public static UserProfileResponse fromDomain(User user) {
        return fromDomain(user, null, null);
    }

    public static UserProfileResponse fromDomain(User user, UUID ownedStoreId) {
        return fromDomain(user, ownedStoreId, null);
    }

    public static UserProfileResponse fromDomain(User user, UUID ownedStoreId, String pendingEmail) {
        Set<String> roleNames = user.getRoles().stream()
                .map(r -> r.getName().name())
                .collect(Collectors.toSet());

        return new UserProfileResponse(
                user.getId(),
                user.getEmail(),
                user.getFirstName(),
                user.getLastName(),
                user.getPhone(),
                user.getStatus(),
                roleNames,
                user.getCreatedAt(),
                ownedStoreId,
                user.isEmailVerified(),
                pendingEmail
        );
    }
}
