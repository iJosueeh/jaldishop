package com.jaldishop.backend.store.domain.model;

import com.jaldishop.backend.shared.domain.CoordinateValidation;
import com.jaldishop.backend.shared.domain.LocationSource;

import java.math.BigDecimal;

/**
 * Value Object inmutable que modela la dirección física y geolocalización de una tienda.
 * Garantiza que latitud y longitud sean coherentes (ambas presentes o ambas ausentes) y en rango válido.
 */
public record StoreLocation(
        String address,
        String addressReference,
        BigDecimal latitude,
        BigDecimal longitude,
        Integer locationAccuracyMeters,
        LocationSource locationSource
) {
    public StoreLocation {
        address = address != null ? address.trim() : null;
        addressReference = addressReference != null ? addressReference.trim() : null;
        CoordinateValidation.validatePairAndRange(latitude, longitude, locationAccuracyMeters);
        latitude = CoordinateValidation.normalizeScale(latitude);
        longitude = CoordinateValidation.normalizeScale(longitude);
    }

    public StoreLocation(String address, String addressReference, BigDecimal latitude, BigDecimal longitude) {
        this(address, addressReference, latitude, longitude, null, null);
    }

    public static StoreLocation of(String address, String addressReference, BigDecimal latitude, BigDecimal longitude) {
        return new StoreLocation(address, addressReference, latitude, longitude, null, null);
    }

    public static StoreLocation of(
            String address,
            String addressReference,
            BigDecimal latitude,
            BigDecimal longitude,
            Integer locationAccuracyMeters,
            LocationSource locationSource
    ) {
        return new StoreLocation(address, addressReference, latitude, longitude, locationAccuracyMeters, locationSource);
    }

    public boolean hasCoordinates() {
        return latitude != null && longitude != null;
    }
}
