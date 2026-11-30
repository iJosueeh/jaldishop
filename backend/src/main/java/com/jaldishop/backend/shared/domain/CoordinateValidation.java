package com.jaldishop.backend.shared.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Utilidad compartida para validar coherencia y rango de coordenadas geográficas.
 */
public final class CoordinateValidation {

    private static final BigDecimal MIN_LAT = new BigDecimal("-90");
    private static final BigDecimal MAX_LAT = new BigDecimal("90");
    private static final BigDecimal MIN_LON = new BigDecimal("-180");
    private static final BigDecimal MAX_LON = new BigDecimal("180");

    private CoordinateValidation() {
    }

    public static void validatePairAndRange(BigDecimal latitude, BigDecimal longitude, Integer accuracyMeters) {
        if ((latitude == null) != (longitude == null)) {
            throw new IllegalArgumentException("Latitud y longitud deben ser ambos nulos o ambos especificados.");
        }
        if (latitude != null && (latitude.compareTo(MIN_LAT) < 0 || latitude.compareTo(MAX_LAT) > 0)) {
            throw new IllegalArgumentException("La latitud debe estar entre -90 y 90 grados.");
        }
        if (longitude != null && (longitude.compareTo(MIN_LON) < 0 || longitude.compareTo(MAX_LON) > 0)) {
            throw new IllegalArgumentException("La longitud debe estar entre -180 y 180 grados.");
        }
        if (accuracyMeters != null && accuracyMeters < 0) {
            throw new IllegalArgumentException("La precisión en metros no puede ser negativa.");
        }
    }

    public static BigDecimal normalizeScale(BigDecimal value) {
        return value != null ? value.setScale(6, RoundingMode.HALF_UP) : null;
    }
}
