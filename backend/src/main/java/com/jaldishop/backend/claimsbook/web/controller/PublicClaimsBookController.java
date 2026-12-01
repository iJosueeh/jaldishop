package com.jaldishop.backend.claimsbook.web.controller;

import com.jaldishop.backend.claimsbook.application.dto.ClaimSubmissionResponse;
import com.jaldishop.backend.claimsbook.application.dto.PublicClaimStatusResponse;
import com.jaldishop.backend.claimsbook.application.service.GetPublicClaimStatusService;
import com.jaldishop.backend.claimsbook.application.service.SubmitClaimService;
import com.jaldishop.backend.claimsbook.web.dto.SubmitClaimRequest;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import com.jaldishop.backend.shared.security.ratelimit.RateLimits;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Locale;

@RestController
@RequestMapping("/api/v1/public/claims-book")
@Validated
public class PublicClaimsBookController {

    private final SubmitClaimService submitService;
    private final GetPublicClaimStatusService statusService;
    private final RateLimits rateLimits;
    private final ClientIpResolver clientIpResolver;

    public PublicClaimsBookController(
            SubmitClaimService submitService,
            GetPublicClaimStatusService statusService,
            RateLimits rateLimits,
            ClientIpResolver clientIpResolver
    ) {
        this.submitService = submitService;
        this.statusService = statusService;
        this.rateLimits = rateLimits;
        this.clientIpResolver = clientIpResolver;
    }

    @PostMapping
    public ResponseEntity<ClaimSubmissionResponse> submit(
            @Valid @RequestBody SubmitClaimRequest request,
            HttpServletRequest httpRequest
    ) {
        String ip = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        if (rateLimits != null) {
            rateLimits.check("claims-book-submit-ip", ip, 5, Duration.ofMinutes(10));
            String emailIdentity = sha256Hex(request.email().trim().toLowerCase(Locale.ROOT));
            rateLimits.check("claims-book-submit-email", emailIdentity, 3, Duration.ofMinutes(10));
        }

        ClaimSubmissionResponse response = submitService.execute(request.toCommand());
        HttpStatus status = response.idempotentReplay() ? HttpStatus.OK : HttpStatus.CREATED;
        return ResponseEntity.status(status).body(response);
    }

    @GetMapping("/{claimCode}")
    public ResponseEntity<PublicClaimStatusResponse> lookupStatus(
            @PathVariable @Size(min = 5, max = 30) String claimCode,
            @RequestParam @NotBlank @Size(min = 6, max = 20) String documentNumber,
            HttpServletRequest httpRequest
    ) {
        String ip = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        if (rateLimits != null) {
            rateLimits.check("claims-book-lookup-ip", ip, 20, Duration.ofMinutes(5));
            rateLimits.check("claims-book-lookup-code", sha256Hex(claimCode.trim().toUpperCase(Locale.ROOT)), 10, Duration.ofMinutes(15));
        }

        return ResponseEntity.ok(statusService.execute(claimCode, documentNumber));
    }

    private static String sha256Hex(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
