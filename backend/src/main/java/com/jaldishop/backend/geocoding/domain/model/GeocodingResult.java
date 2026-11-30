package com.jaldishop.backend.geocoding.domain.model;

/**
 * Resultado normalizado de geocoding directo o inverso acotado a Perú.
 */
public record GeocodingResult(
        String displayName,
        double latitude,
        double longitude,
        String road,
        String houseNumber,
        String suburb,
        String city,
        String province,
        String state
) {}
