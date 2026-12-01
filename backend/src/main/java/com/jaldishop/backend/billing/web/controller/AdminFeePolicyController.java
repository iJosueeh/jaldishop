package com.jaldishop.backend.billing.web.controller;

import com.jaldishop.backend.billing.application.service.ManageFeePolicyService;
import com.jaldishop.backend.billing.web.dto.AdminFeePolicyResponse;
import com.jaldishop.backend.billing.web.dto.UpdateFeePolicyStatusRequest;
import com.jaldishop.backend.billing.web.dto.UpsertFeePolicyRequest;
import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/fee-policies")
@PreAuthorize("hasRole('ADMIN')")
@Validated
public class AdminFeePolicyController {

    private final ManageFeePolicyService service;
    private final ClientIpResolver clientIpResolver;

    public AdminFeePolicyController(
            ManageFeePolicyService service,
            ClientIpResolver clientIpResolver
    ) {
        this.service = service;
        this.clientIpResolver = clientIpResolver;
    }

    @GetMapping
    public ResponseEntity<List<AdminFeePolicyResponse>> list(
            @RequestParam(required = false) @Size(max = 120) String query,
            @RequestParam(required = false) Boolean isActive,
            @RequestParam(required = false, defaultValue = "ALL") String scope
    ) {
        return ResponseEntity.ok(service.list(query, isActive, scope));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminFeePolicyResponse> getById(@PathVariable String id) {
        return ResponseEntity.ok(service.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN') and principal.primaryAdmin")
    public ResponseEntity<AdminFeePolicyResponse> create(
            @RequestBody @Valid UpsertFeePolicyRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.create(request, adminId, ipAddress));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') and principal.primaryAdmin")
    public ResponseEntity<AdminFeePolicyResponse> update(
            @PathVariable String id,
            @RequestBody @Valid UpsertFeePolicyRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        return ResponseEntity.ok(service.update(id, request, adminId, ipAddress));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN') and principal.primaryAdmin")
    public ResponseEntity<AdminFeePolicyResponse> updateStatus(
            @PathVariable String id,
            @RequestBody @Valid UpdateFeePolicyStatusRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        return ResponseEntity.ok(service.updateStatus(id, request.isActive(), adminId, ipAddress));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') and principal.primaryAdmin")
    public ResponseEntity<Void> delete(
            @PathVariable String id,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        service.delete(id, adminId, ipAddress);
        return ResponseEntity.noContent().build();
    }
}
