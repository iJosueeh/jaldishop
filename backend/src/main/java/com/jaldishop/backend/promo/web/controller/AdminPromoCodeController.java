package com.jaldishop.backend.promo.web.controller;

import com.jaldishop.backend.promo.application.dto.PromoCodeResponse;
import com.jaldishop.backend.promo.application.service.ManageAdminPromoCodeService;
import com.jaldishop.backend.promo.web.dto.TogglePromoCodeRequest;
import com.jaldishop.backend.promo.web.dto.UpsertPromoCodeRequest;
import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/promo-codes")
@PreAuthorize("hasRole('ADMIN')")
@Validated
public class AdminPromoCodeController {

    private final ManageAdminPromoCodeService service;
    private final ClientIpResolver clientIpResolver;

    public AdminPromoCodeController(ManageAdminPromoCodeService service) {
        this(service, null);
    }

    @Autowired
    public AdminPromoCodeController(
            ManageAdminPromoCodeService service,
            ClientIpResolver clientIpResolver
    ) {
        this.service = service;
        this.clientIpResolver = clientIpResolver;
    }

    @GetMapping
    public ResponseEntity<List<PromoCodeResponse>> listGlobal(
            @RequestParam(required = false) @Size(max = 100) String query,
            @RequestParam(required = false) String status
    ) {
        if ((query == null || query.isBlank()) && (status == null || status.isBlank())) {
            return ResponseEntity.ok(service.listAllGlobal());
        }
        return ResponseEntity.ok(service.listAllGlobal(query, status));
    }

    @PostMapping
    public ResponseEntity<PromoCodeResponse> create(
            @Valid @RequestBody UpsertPromoCodeRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = resolveIp(httpRequest);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.create(request.toCommand(), adminId, ipAddress));
    }

    @PutMapping("/{id}")
    public ResponseEntity<PromoCodeResponse> update(
            @PathVariable UUID id,
            @Valid @RequestBody UpsertPromoCodeRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = resolveIp(httpRequest);
        return ResponseEntity.ok(service.update(id, request.toCommand(), adminId, ipAddress));
    }

    @PatchMapping("/{id}/toggle")
    public ResponseEntity<PromoCodeResponse> toggle(
            @PathVariable UUID id,
            @Valid @RequestBody TogglePromoCodeRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = resolveIp(httpRequest);
        return ResponseEntity.ok(service.toggleActive(id, request.active(), adminId, ipAddress));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable UUID id,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = resolveIp(httpRequest);
        service.delete(id, adminId, ipAddress);
        return ResponseEntity.noContent().build();
    }

    private String resolveIp(HttpServletRequest httpRequest) {
        if (clientIpResolver != null && httpRequest != null) {
            return clientIpResolver.resolveOrRemoteAddr(httpRequest);
        }
        return httpRequest != null ? httpRequest.getRemoteAddr() : null;
    }
}
