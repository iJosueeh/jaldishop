package com.jaldishop.backend.geocoding.application.service;

import com.jaldishop.backend.geocoding.domain.model.GeocodingResult;
import com.jaldishop.backend.geocoding.domain.port.GeocodingProvider;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
public class GeocodingService {

    private static final int MAX_CACHE_ENTRIES = 1000;
    private static final long CACHE_TTL_SECONDS = 900L; // 15 min
    private static final Pattern NUMBER_LETTER = Pattern.compile("(\\d+)([a-zA-ZáéíóúÁÉÍÓÚñÑ]+)");
    private static final Pattern LETTER_NUMBER = Pattern.compile("([a-zA-ZáéíóúÁÉÍÓÚñÑ]+)(\\d+)");

    private final GeocodingProvider geocodingProvider;

    private final Map<String, CacheEntry<List<GeocodingResult>>> searchCache = Collections.synchronizedMap(
            new LinkedHashMap<>(128, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, CacheEntry<List<GeocodingResult>>> eldest) {
                    return size() > MAX_CACHE_ENTRIES;
                }
            }
    );

    private final Map<String, CacheEntry<Optional<GeocodingResult>>> reverseCache = Collections.synchronizedMap(
            new LinkedHashMap<>(128, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, CacheEntry<Optional<GeocodingResult>>> eldest) {
                    return size() > MAX_CACHE_ENTRIES;
                }
            }
    );

    public GeocodingService(GeocodingProvider geocodingProvider) {
        this.geocodingProvider = geocodingProvider;
    }

    public List<GeocodingResult> search(String rawQuery, double biasLat, double biasLon) {
        String normalized = normalizeQuery(rawQuery);
        if (normalized.length() < 3) {
            return List.of();
        }
        if (normalized.length() > 150) {
            normalized = normalized.substring(0, 150).trim();
        }

        String cacheKey = normalized.toLowerCase(Locale.ROOT)
                + "|" + Math.round(biasLat * 100.0) / 100.0
                + "|" + Math.round(biasLon * 100.0) / 100.0;

        CacheEntry<List<GeocodingResult>> cached = searchCache.get(cacheKey);
        if (cached != null && !cached.isExpired()) {
            return cached.value();
        }

        List<GeocodingResult> results = geocodingProvider.search(normalized, biasLat, biasLon);
        if (results == null) {
            results = List.of();
        }
        searchCache.put(cacheKey, new CacheEntry<>(results, Instant.now().plusSeconds(CACHE_TTL_SECONDS)));
        return results;
    }

    public Optional<GeocodingResult> reverse(double latitude, double longitude) {
        if (latitude < -90.0 || latitude > 90.0 || longitude < -180.0 || longitude > 180.0) {
            throw new IllegalArgumentException("Coordenadas fuera de rango válido.");
        }

        // Redondear a 4 decimales (~11 m) para maximizar cache hits sin perder precisión de calle
        double roundedLat = Math.round(latitude * 10000.0) / 10000.0;
        double roundedLon = Math.round(longitude * 10000.0) / 10000.0;
        String cacheKey = roundedLat + "|" + roundedLon;

        CacheEntry<Optional<GeocodingResult>> cached = reverseCache.get(cacheKey);
        if (cached != null && !cached.isExpired()) {
            return cached.value();
        }

        Optional<GeocodingResult> result = geocodingProvider.reverse(latitude, longitude);
        reverseCache.put(cacheKey, new CacheEntry<>(result, Instant.now().plusSeconds(CACHE_TTL_SECONDS)));
        return result;
    }

    public String normalizeQuery(String rawQuery) {
        if (rawQuery == null) {
            return "";
        }
        String clean = rawQuery.replaceAll("[\\p{Cntrl}]", " ").trim();
        clean = NUMBER_LETTER.matcher(clean).replaceAll("$1 $2");
        clean = LETTER_NUMBER.matcher(clean).replaceAll("$1 $2");

        clean = clean
                .replaceAll("(?i)\\bC\\.\\s*", "Calle ")
                .replaceAll("(?i)\\bCl\\.\\s*", "Calle ")
                .replaceAll("(?i)\\bAv\\.\\s*", "Avenida ")
                .replaceAll("(?i)\\bAvda\\.\\s*", "Avenida ")
                .replaceAll("(?i)\\bJr\\.\\s*", "Jirón ")
                .replaceAll("(?i)\\bPje\\.\\s*", "Pasaje ")
                .replaceAll("(?i)\\bMz\\.\\s*", "Manzana ")
                .replaceAll("(?i)\\bLt\\.\\s*", "Lote ")
                .replaceAll("(?i)\\bUrb\\.\\s*", "Urbanización ")
                .replaceAll("(?i)\\bVMT\\b", "Villa María del Triunfo")
                .replaceAll("(?i)\\bSJM\\b", "San Juan de Miraflores")
                .replaceAll("(?i)\\bSJL\\b", "San Juan de Lurigancho")
                .replaceAll("(?i)\\bVES\\b", "Villa El Salvador")
                // Códigos postales peruanos (5-6 dígitos) suelen romper coincidencias en OSM/Photon
                .replaceAll("(?i)(?<!(?:nro|num|#|km|mz|lt)\\s?)\\b\\d{5,6}\\b", "");

        return clean.replaceAll("\\s+", " ").trim();
    }

    private record CacheEntry<T>(T value, Instant expiresAt) {
        boolean isExpired() {
            return Instant.now().isAfter(expiresAt);
        }
    }
}
