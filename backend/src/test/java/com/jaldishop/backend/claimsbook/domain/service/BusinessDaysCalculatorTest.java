package com.jaldishop.backend.claimsbook.domain.service;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class BusinessDaysCalculatorTest {

    @Test
    void calculates15BusinessDaysExcludingWeekendsInLimaTimezone() {
        BusinessDaysCalculator calculator = new BusinessDaysCalculator(Set.of());
        // Monday 2026-11-02 23:30 UTC -> 18:30 America/Lima (still 2026-11-02)
        Instant submittedAt = Instant.parse("2026-11-02T23:30:00Z");

        LocalDate maxDate = calculator.calculateMaxResponseDate(submittedAt);

        // 3 full weeks = 15 business days -> Monday 2026-11-23
        assertThat(maxDate).isEqualTo(LocalDate.of(2026, 11, 23));
    }

    @Test
    void skipsConfiguredPeruvianHolidaysAndUtcBoundaryInLima() {
        // 2026-11-03T04:30:00Z is 2026-11-02 23:30 in America/Lima (UTC-5)
        Instant submittedAt = Instant.parse("2026-11-03T04:30:00Z");
        BusinessDaysCalculator calculator = new BusinessDaysCalculator(
                Set.of(LocalDate.of(2026, 11, 10), LocalDate.of(2026, 11, 11))
        );

        LocalDate maxDate = calculator.calculateMaxResponseDate(submittedAt);

        // 2 holidays push Monday 2026-11-23 to Wednesday 2026-11-25
        assertThat(maxDate).isEqualTo(LocalDate.of(2026, 11, 25));
    }

    @Test
    void computesPositiveZeroAndNegativeRemainingBusinessDays() {
        BusinessDaysCalculator calculator = new BusinessDaysCalculator(Set.of());
        LocalDate deadline = LocalDate.of(2026, 11, 20); // Friday

        assertThat(calculator.remainingBusinessDays(deadline, LocalDate.of(2026, 11, 20))).isZero();
        assertThat(calculator.remainingBusinessDays(deadline, LocalDate.of(2026, 11, 18))).isEqualTo(2);
        // Monday 2026-11-23 is 1 business day after Friday 2026-11-20 (skips Sat/Sun)
        assertThat(calculator.remainingBusinessDays(deadline, LocalDate.of(2026, 11, 23))).isEqualTo(-1);
    }
}
