package com.jaldishop.backend.identity.web.controller;

import com.jaldishop.backend.identity.application.command.RequestEmailChangeCommand;
import com.jaldishop.backend.identity.application.command.UpdateProfileCommand;
import com.jaldishop.backend.identity.application.port.EmailChangeRepository;
import com.jaldishop.backend.identity.application.service.CancelEmailChangeService;
import com.jaldishop.backend.identity.application.service.GetMyProfileService;
import com.jaldishop.backend.identity.application.service.RequestEmailChangeService;
import com.jaldishop.backend.identity.application.service.ResendEmailChangeService;
import com.jaldishop.backend.identity.application.service.UpdateProfileService;
import com.jaldishop.backend.identity.domain.model.User;
import com.jaldishop.backend.identity.web.dto.EmailChangeStatusResponse;
import com.jaldishop.backend.identity.web.dto.RequestEmailChangeRequest;
import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.identity.web.dto.UpdateUserRequest;
import com.jaldishop.backend.identity.web.dto.UserProfileResponse;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import com.jaldishop.backend.shared.security.ratelimit.RateLimits;
import com.jaldishop.backend.store.domain.model.Store;
import com.jaldishop.backend.store.domain.repository.StoreRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final GetMyProfileService getMyProfileService;
    private final UpdateProfileService updateProfileService;
    private final RequestEmailChangeService requestEmailChangeService;
    private final ResendEmailChangeService resendEmailChangeService;
    private final CancelEmailChangeService cancelEmailChangeService;
    private final RateLimits rateLimits;
    private final ClientIpResolver clientIpResolver;

    @Autowired(required = false)
    private StoreRepository storeRepository;

    @Autowired(required = false)
    private EmailChangeRepository emailChangeRepository;

    @Autowired
    public UserController(
            GetMyProfileService getMyProfileService,
            UpdateProfileService updateProfileService,
            RequestEmailChangeService requestEmailChangeService,
            ResendEmailChangeService resendEmailChangeService,
            CancelEmailChangeService cancelEmailChangeService,
            RateLimits rateLimits,
            ClientIpResolver clientIpResolver
    ) {
        this.getMyProfileService = getMyProfileService;
        this.updateProfileService = updateProfileService;
        this.requestEmailChangeService = requestEmailChangeService;
        this.resendEmailChangeService = resendEmailChangeService;
        this.cancelEmailChangeService = cancelEmailChangeService;
        this.rateLimits = rateLimits;
        this.clientIpResolver = clientIpResolver;
    }

    public UserController(GetMyProfileService getMyProfileService, UpdateProfileService updateProfileService) {
        this(getMyProfileService, updateProfileService, null, null, null, null, null);
    }

    @GetMapping("/me")
    public ResponseEntity<UserProfileResponse> getMyProfile(
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        User user = getMyProfileService.execute(principal.userId());
        return ResponseEntity.ok(UserProfileResponse.fromDomain(
                user,
                resolveOwnedStoreId(user.getId()),
                resolvePendingEmail(user.getId())
        ));
    }

    @PutMapping("/me")
    public ResponseEntity<UserProfileResponse> updateProfile(
            @AuthenticationPrincipal JwtPrincipal principal,
            @Valid @RequestBody UpdateUserRequest request
    ) {
        UpdateProfileCommand command = new UpdateProfileCommand(
                principal.userId(),
                request.firstName(),
                request.lastName(),
                request.phone()
        );

        User user = updateProfileService.execute(command);
        return ResponseEntity.ok(UserProfileResponse.fromDomain(
                user,
                resolveOwnedStoreId(user.getId()),
                resolvePendingEmail(user.getId())
        ));
    }

    @PostMapping("/me/email-change")
    public ResponseEntity<EmailChangeStatusResponse> requestEmailChange(
            @AuthenticationPrincipal JwtPrincipal principal,
            @Valid @RequestBody RequestEmailChangeRequest request,
            @RequestHeader(value = "Origin", required = false) String origin,
            HttpServletRequest httpRequest
    ) {
        String ip = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        rateLimits.check("email-change-request", principal.userId() + ":" + ip, 5, Duration.ofMinutes(15));
        String pendingEmail = requestEmailChangeService.execute(new RequestEmailChangeCommand(
                principal.userId(),
                request.currentPassword(),
                request.newEmail(),
                origin
        ));
        return ResponseEntity.accepted()
                .header("Cache-Control", "no-store")
                .body(new EmailChangeStatusResponse(pendingEmail));
    }

    @PostMapping("/me/email-change/resend")
    public ResponseEntity<EmailChangeStatusResponse> resendEmailChange(
            @AuthenticationPrincipal JwtPrincipal principal,
            @RequestHeader(value = "Origin", required = false) String origin,
            HttpServletRequest httpRequest
    ) {
        String ip = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        rateLimits.check("email-change-resend", principal.userId() + ":" + ip, 5, Duration.ofMinutes(15));
        String pendingEmail = resendEmailChangeService.execute(principal.userId(), origin);
        return ResponseEntity.accepted()
                .header("Cache-Control", "no-store")
                .body(new EmailChangeStatusResponse(pendingEmail));
    }

    @DeleteMapping("/me/email-change")
    public ResponseEntity<Void> cancelEmailChange(
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        cancelEmailChangeService.execute(principal.userId());
        return ResponseEntity.noContent().build();
    }

    private UUID resolveOwnedStoreId(UUID userId) {
        if (storeRepository == null || userId == null) {
            return null;
        }
        return storeRepository.findByOwnerUserId(userId)
                .map(Store::getId)
                .orElse(null);
    }

    private String resolvePendingEmail(UUID userId) {
        if (emailChangeRepository == null || userId == null) {
            return null;
        }
        return emailChangeRepository.findPendingEmail(userId, Instant.now()).orElse(null);
    }

}
