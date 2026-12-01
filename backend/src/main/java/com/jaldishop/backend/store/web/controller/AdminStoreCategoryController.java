package com.jaldishop.backend.store.web.controller;

import com.jaldishop.backend.shared.security.JwtPrincipal;
import com.jaldishop.backend.shared.security.ratelimit.ClientIpResolver;
import com.jaldishop.backend.store.application.service.ManageAdminStoreCategoryService;
import com.jaldishop.backend.store.domain.enums.StoreCategoryStatus;
import com.jaldishop.backend.store.web.dto.AdminStoreCategoryResponse;
import com.jaldishop.backend.store.web.dto.UpdateStoreCategoryStatusRequest;
import com.jaldishop.backend.store.web.dto.UpsertStoreCategoryRequest;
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
@RequestMapping("/api/v1/admin/store-categories")
@PreAuthorize("hasRole('ADMIN')")
@Validated
public class AdminStoreCategoryController {

    private final ManageAdminStoreCategoryService service;
    private final ClientIpResolver clientIpResolver;

    public AdminStoreCategoryController(
            ManageAdminStoreCategoryService service,
            ClientIpResolver clientIpResolver
    ) {
        this.service = service;
        this.clientIpResolver = clientIpResolver;
    }

    @GetMapping
    public ResponseEntity<List<AdminStoreCategoryResponse>> list(
            @RequestParam(required = false) @Size(max = 120) String query,
            @RequestParam(required = false) StoreCategoryStatus status
    ) {
        return ResponseEntity.ok(service.list(query, status));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminStoreCategoryResponse> getById(@PathVariable UUID id) {
        return ResponseEntity.ok(service.getById(id));
    }

    @PostMapping
    public ResponseEntity<AdminStoreCategoryResponse> create(
            @RequestBody @Valid UpsertStoreCategoryRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.create(request, adminId, null, ipAddress));
    }

    @PutMapping("/{id}")
    public ResponseEntity<AdminStoreCategoryResponse> update(
            @PathVariable UUID id,
            @RequestBody @Valid UpsertStoreCategoryRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        return ResponseEntity.ok(service.update(id, request, adminId, null, ipAddress));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<AdminStoreCategoryResponse> updateStatus(
            @PathVariable UUID id,
            @RequestBody @Valid UpdateStoreCategoryStatusRequest request,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        return ResponseEntity.ok(service.updateStatus(id, request.status(), adminId, null, ipAddress));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable UUID id,
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        UUID adminId = principal != null ? principal.userId() : null;
        String ipAddress = clientIpResolver.resolveOrRemoteAddr(httpRequest);
        service.delete(id, adminId, null, ipAddress);
        return ResponseEntity.noContent().build();
    }
}
