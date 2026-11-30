package com.jaldishop.backend.shared.domain;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CoordinateValidationTest {

    @Test
    void acceptsValidPeruCoordinatesAndNormalizesScale() {
        CoordinateValidation.validatePairAndRange(
                new BigDecimal("-12.1211456"),
                new BigDecimal("-77.0297123"),
                15
        );
        assertThat(CoordinateValidation.normalizeScale(new BigDecimal("-12.1211456")))
                .isEqualByComparingTo("-12.121146");
    }

    @Test
    void rejectsUnpairedCoordinates() {
        assertThatThrownBy(() -> CoordinateValidation.validatePairAndRange(
                new BigDecimal("-12.12"), null, null))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> CoordinateValidation.validatePairAndRange(
                null, new BigDecimal("-77.03"), null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsOutOfRangeAndNegativeAccuracy() {
        assertThatThrownBy(() -> CoordinateValidation.validatePairAndRange(
                new BigDecimal("-91.0"), new BigDecimal("-77.0"), null))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> CoordinateValidation.validatePairAndRange(
                new BigDecimal("-12.0"), new BigDecimal("181.0"), null))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> CoordinateValidation.validatePairAndRange(
                new BigDecimal("-12.0"), new BigDecimal("-77.0"), -5))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
