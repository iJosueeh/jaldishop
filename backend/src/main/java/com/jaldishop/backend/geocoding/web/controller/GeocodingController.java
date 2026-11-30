package com.jaldishop.backend.geocoding.web.controller;

import com.jaldishop.backend.geocoding.application.service.GeocodingService;
import com.jaldishop.backend.geocoding.domain.model.GeocodingResult;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayDeque;
import java.util.Collections;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/geocoding")
public class GeocodingController {

    private static final int MAX_REQUESTS_PER_MINUTE = 30;
    private static final long WINDOW_MS = 60_000L;
    private static final int MAX_TRACKED_IPS = 2000;

    private final GeocodingService geocodingService;
    private final Map<String, Deque<Long>> rateLimitBuckets = Collections.synchronizedMap(
            new LinkedHashMap<>(128, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, Deque<Long>> eldest) {
                    return size() > MAX_TRACKED_IPS;
                }
            }
    );

    public GeocodingController(GeocodingService geocodingService) {
        this.geocodingService = geocodingService;
    }

    @GetMapping("/search")
    public ResponseEntity<List<GeocodingResult>> search(
            @RequestParam("q") String query,
            @RequestParam(value = "lat", defaultValue = "-12.046374") double lat,
            @RequestParam(value = "lon", defaultValue = "-77.042793") double lon,
            HttpServletRequest request
    ) {
        if (!allowRequest(extractClientIp(request))) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).build();
        }
        if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(geocodingService.search(query, lat, lon));
    }

    @GetMapping("/reverse")
    public ResponseEntity<GeocodingResult> reverse(
            @RequestParam("lat") double lat,
            @RequestParam("lon") double lon,
            HttpServletRequest request
    ) {
        if (!allowRequest(extractClientIp(request))) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).build();
        }
        if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) {
            return ResponseEntity.badRequest().build();
        }
        return geocodingService.reverse(lat, lon)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    private boolean allowRequest(String clientIp) {
        long now = System.currentTimeMillis();
        synchronized (rateLimitBuckets) {
            Deque<Long> timestamps = rateLimitBuckets.computeIfAbsent(clientIp, k -> new ArrayDeque<>());
            while (!timestamps.isEmpty() && now - timestamps.peekFirst() > WINDOW_MS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= MAX_REQUESTS_PER_MINUTE) {
                return false;
            }
            timestamps.addLast(now);
            return true;
        }
    }

    private String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}
