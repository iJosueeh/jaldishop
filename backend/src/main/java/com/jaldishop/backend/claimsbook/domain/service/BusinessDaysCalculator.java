package com.jaldishop.backend.claimsbook.domain.service;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collections;
import java.util.Objects;
import java.util.Set;

/**
 * Pure domain service for calculating statutory working-day deadlines in Peru (America/Lima)
 * according to Ley N° 29571 Art. 24 and D.S. 011-2011-PCM (15 non-extendable business days).
 */
public class BusinessDaysCalculator {

    public static final ZoneId LIMA_ZONE = ZoneId.of("America/Lima");
    public static final int LEGAL_RESPONSE_BUSINESS_DAYS = 15;

    private final Set<LocalDate> holidays;

    public BusinessDaysCalculator(Set<LocalDate> holidays) {
        this.holidays = holidays == null ? Collections.emptySet() : Set.copyOf(holidays);
    }

    public LocalDate calculateMaxResponseDate(Instant submittedAt) {
        Objects.requireNonNull(submittedAt, "submittedAt is required");
        LocalDate startDate = submittedAt.atZone(LIMA_ZONE).toLocalDate();
        return addBusinessDays(startDate, LEGAL_RESPONSE_BUSINESS_DAYS);
    }

    public LocalDate addBusinessDays(LocalDate startDate, int businessDays) {
        Objects.requireNonNull(startDate, "startDate is required");
        if (businessDays < 0) {
            throw new IllegalArgumentException("businessDays must be >= 0");
        }
        LocalDate current = startDate;
        int added = 0;
        while (added < businessDays) {
            current = current.plusDays(1);
            if (isBusinessDay(current)) {
                added++;
            }
        }
        return current;
    }

    /**
     * Counts remaining business days between {@code referenceDate} (exclusive) and {@code maxResponseDate} (inclusive).
     * Returns 0 if due today, and negative values if overdue.
     */
    public int remainingBusinessDays(LocalDate maxResponseDate, LocalDate referenceDate) {
        Objects.requireNonNull(maxResponseDate, "maxResponseDate is required");
        Objects.requireNonNull(referenceDate, "referenceDate is required");

        if (referenceDate.equals(maxResponseDate)) {
            return 0;
        }
        if (referenceDate.isBefore(maxResponseDate)) {
            int count = 0;
            LocalDate cursor = referenceDate;
            while (cursor.isBefore(maxResponseDate)) {
                cursor = cursor.plusDays(1);
                if (isBusinessDay(cursor)) {
                    count++;
                }
            }
            return count;
        }
        int overdue = 0;
        LocalDate cursor = maxResponseDate;
        while (cursor.isBefore(referenceDate)) {
            cursor = cursor.plusDays(1);
            if (isBusinessDay(cursor)) {
                overdue++;
            }
        }
        return -overdue;
    }

    public boolean isBusinessDay(LocalDate date) {
        DayOfWeek dow = date.getDayOfWeek();
        if (dow == DayOfWeek.SATURDAY || dow == DayOfWeek.SUNDAY) {
            return false;
        }
        return !holidays.contains(date);
    }
}
