package com.jaldishop.backend.claimsbook.web.controller;

import com.jaldishop.backend.claimsbook.application.dto.AdminClaimDetailResponse;
import com.jaldishop.backend.claimsbook.application.dto.AdminClaimPiiResponse;
import com.jaldishop.backend.claimsbook.application.dto.AdminClaimSummaryResponse;
import com.jaldishop.backend.claimsbook.application.dto.AdminClaimsSummaryMetricsResponse;
import com.jaldishop.backend.claimsbook.application.service.AdminClaimsBookService;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimStatus;
import com.jaldishop.backend.claimsbook.domain.enums.ClaimType;
import com.jaldishop.backend.claimsbook.domain.service.BusinessDaysCalculator;
import com.jaldishop.backend.claimsbook.web.dto.RespondClaimRequest;
import com.jaldishop.backend.claimsbook.web.dto.UpdateClaimStatusRequest;
import com.jaldishop.backend.identity.domain.repository.UserRepository;
import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import com.jaldishop.backend.shared.security.ratelimit.RateLimits;
import com.jaldishop.backend.shared.web.dto.CustomerPageResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/claims-book")
@PreAuthorize("hasRole('ADMIN')")
@Validated
public class AdminClaimsBookController {

    private final AdminClaimsBookService service;
    private final UserRepository userRepository;
    private final ClientIpResolver clientIpResolver;
    private final RateLimits rateLimits;
    private final Clock clock;

    public AdminClaimsBookController(
            AdminClaimsBookService service,
            UserRepository userRepository,
            ClientIpResolver clientIpResolver,
            Clock clock
    ) {
        this(service, userRepository, clientIpResolver, null, clock);
    }

    @Autowired
    public AdminClaimsBookController(
            AdminClaimsBookService service,
            UserRepository userRepository,
            ClientIpResolver clientIpResolver,
            RateLimits rateLimits,
            Clock clock
    ) {
        this.service = service;
        this.userRepository = userRepository;
        this.clientIpResolver = clientIpResolver;
        this.rateLimits = rateLimits;
        this.clock = clock;
    }

    @GetMapping
    public ResponseEntity<CustomerPageResponse<AdminClaimSummaryResponse>> list(
            @RequestParam(required = false) ClaimStatus status,
            @RequestParam(required = false) ClaimType claimType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) @Size(max = 100) String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(service.list(status, claimType, fromDate, toDate, query, page, size));
    }

    @GetMapping("/summary")
    public ResponseEntity<AdminClaimsSummaryMetricsResponse> summary() {
        return ResponseEntity.ok(service.getSummaryMetrics());
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminClaimDetailResponse> getDetail(@PathVariable UUID id) {
        return ResponseEntity.ok(service.getDetail(id));
    }

    @PostMapping("/{id}/reveal-pii")
    public ResponseEntity<AdminClaimPiiResponse> revealPii(
            @PathVariable UUID id,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        if (rateLimits != null && adminId != null) {
            rateLimits.checkAuthenticated("claims-book-pii-reveal", adminId, 20, Duration.ofMinutes(10));
        }
        String adminEmail = resolveAdminEmail(adminId);
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        return ResponseEntity.ok(service.revealPii(id, adminId, adminEmail, ipAddress));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<AdminClaimDetailResponse> updateStatus(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateClaimStatusRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String adminEmail = resolveAdminEmail(adminId);
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        return ResponseEntity.ok(service.updateStatus(id, request.status(), adminId, adminEmail, ipAddress));
    }

    @PatchMapping("/{id}/respond")
    public ResponseEntity<AdminClaimDetailResponse> respond(
            @PathVariable UUID id,
            @Valid @RequestBody RespondClaimRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String adminEmail = resolveAdminEmail(adminId);
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        return ResponseEntity.ok(service.respond(id, request.officialResponse(), request.status(), adminId, adminEmail, ipAddress));
    }

    @GetMapping(value = "/export", produces = "text/csv")
    public ResponseEntity<StreamingResponseBody> exportCsv(
            @RequestParam(required = false) ClaimStatus status,
            @RequestParam(required = false) ClaimType claimType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) @Size(max = 100) String query
    ) {
        String today = clock.instant().atZone(BusinessDaysCalculator.LIMA_ZONE).toLocalDate().toString();
        String filename = "libro-reclamaciones-" + today + ".csv";

        StreamingResponseBody body = outputStream ->
                service.exportCsv(outputStream, status, claimType, fromDate, toDate, query);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(body);
    }

    private String resolveAdminEmail(UUID adminId) {
        if (adminId == null || userRepository == null) {
            return "admin@jaldishop.com";
        }
        return userRepository.findById(adminId)
                .map(u -> u.getEmail())
                .orElse("admin@jaldishop.com");
    }
}
