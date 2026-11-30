package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.domain.CapacityErrorCodes;
import com.jaldishop.backend.capacity.domain.model.CapacityConfiguration;
import com.jaldishop.backend.capacity.domain.model.CapacityException;
import com.jaldishop.backend.capacity.domain.model.CapacityPeriod;
import com.jaldishop.backend.capacity.domain.repository.CapacityConfigurationRepository;
import com.jaldishop.backend.capacity.domain.repository.CapacityExceptionRepository;
import com.jaldishop.backend.shared.exception.ConflictException;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

/**
 * Validador centralizado de solapamientos y serialización por tienda/día o fecha.
 */
@Component
public class CapacityOverlapValidator {

    private final CapacityConfigurationRepository configurationRepository;
    private final CapacityExceptionRepository exceptionRepository;

    public CapacityOverlapValidator(
            CapacityConfigurationRepository configurationRepository,
            CapacityExceptionRepository exceptionRepository
    ) {
        this.configurationRepository = configurationRepository;
        this.exceptionRepository = exceptionRepository;
    }

    public void acquireOrderedDayLocks(UUID storeId, int dayA, int dayB) {
        int first = Math.min(dayA, dayB);
        int second = Math.max(dayA, dayB);
        configurationRepository.acquireDayLock(storeId, first);
        if (first != second) {
            configurationRepository.acquireDayLock(storeId, second);
        }
    }

    public void acquireOrderedDateLocks(UUID storeId, LocalDate dateA, LocalDate dateB) {
        if (dateA.equals(dateB)) {
            exceptionRepository.acquireDateLock(storeId, dateA);
            return;
        }
        LocalDate first = dateA.isBefore(dateB) ? dateA : dateB;
        LocalDate second = dateA.isBefore(dateB) ? dateB : dateA;
        exceptionRepository.acquireDateLock(storeId, first);
        exceptionRepository.acquireDateLock(storeId, second);
    }

    public void validateConfigurationOverlap(UUID storeId, int dayOfWeek, CapacityPeriod period, UUID excludeId) {
        CapacityPeriod effective = period != null ? period : CapacityPeriod.allDay();
        Optional<CapacityConfiguration> conflict = configurationRepository.findFirstOverlappingActive(
                storeId,
                dayOfWeek,
                effective.startTime(),
                effective.endTime(),
                excludeId
        );

        if (conflict.isPresent()) {
            String range = conflict.get().getPeriod().formatRange();
            throw new ConflictException(
                    CapacityErrorCodes.CAPACITY_SLOT_OVERLAP,
                    "El horario se cruza con la franja activa existente (" + range + ") para este día."
            );
        }
    }

    public void validateExceptionOverlap(UUID storeId, LocalDate serviceDate, CapacityPeriod period, UUID excludeId) {
        CapacityPeriod effective = period != null ? period : CapacityPeriod.allDay();
        Optional<CapacityException> conflict = exceptionRepository.findFirstOverlappingActive(
                storeId,
                serviceDate,
                effective.startTime(),
                effective.endTime(),
                excludeId
        );

        if (conflict.isPresent()) {
            CapacityException existing = conflict.get();
            String range = existing.getPeriod().formatRange();
            if (existing.getPeriod().isAllDay() && existing.getExceptionCapacity() == 0) {
                throw new ConflictException(
                        CapacityErrorCodes.CAPACITY_EXCEPTION_OVERLAP,
                        "Ya existe una excepción de cierre de día completo activa para esta fecha."
                );
            }
            throw new ConflictException(
                    CapacityErrorCodes.CAPACITY_EXCEPTION_OVERLAP,
                    "La excepción se cruza con otra excepción activa existente (" + range + ") para esta fecha."
            );
        }
    }
}
