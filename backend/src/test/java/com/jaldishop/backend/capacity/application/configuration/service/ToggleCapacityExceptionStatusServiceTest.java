package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.domain.CapacityErrorCodes;
import com.jaldishop.backend.capacity.domain.enums.CapacityExceptionStatus;
import com.jaldishop.backend.capacity.domain.model.CapacityException;
import com.jaldishop.backend.capacity.domain.repository.CapacityConfigurationRepository;
import com.jaldishop.backend.capacity.domain.repository.CapacityExceptionRepository;
import com.jaldishop.backend.shared.exception.ConflictException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ToggleCapacityExceptionStatusServiceTest {

    @Mock
    private CapacityExceptionRepository repository;

    @Mock
    private CapacityConfigurationRepository configurationRepository;

    private ToggleCapacityExceptionStatusService service;
    private UUID storeId;
    private UUID exceptionId;

    @BeforeEach
    void setUp() {
        CapacityOverlapValidator validator = new CapacityOverlapValidator(configurationRepository, repository);
        service = new ToggleCapacityExceptionStatusService(repository, validator);
        storeId = UUID.randomUUID();
        exceptionId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Bloquear reactivación de excepción cuando choca con otra activa")
    void blockReactivationWhenOverlapsActiveException() {
        LocalDate date = LocalDate.of(2026, 12, 24);
        CapacityException inactive = CapacityException.reconstitute(
                exceptionId, storeId, date, LocalTime.of(10, 0), LocalTime.of(14, 0),
                5, "Navidad mañana", CapacityExceptionStatus.INACTIVE, Instant.now(), Instant.now());
        CapacityException activeClosure = CapacityException.create(storeId, date, null, null, 0, "Cerrado");

        when(repository.findById(exceptionId)).thenReturn(Optional.of(inactive));
        when(repository.findFirstOverlappingActive(storeId, date, LocalTime.of(10, 0), LocalTime.of(14, 0), exceptionId))
                .thenReturn(Optional.of(activeClosure));

        ConflictException ex = assertThrows(ConflictException.class, () -> service.activate(exceptionId, storeId));
        assertEquals(CapacityErrorCodes.CAPACITY_EXCEPTION_OVERLAP, ex.getCode());
        verify(repository, never()).save(any());
    }

    @Test
    @DisplayName("Permitir reactivación de excepción cuando no hay solapamiento")
    void allowReactivationWhenNoOverlap() {
        LocalDate date = LocalDate.of(2026, 12, 24);
        CapacityException inactive = CapacityException.reconstitute(
                exceptionId, storeId, date, LocalTime.of(10, 0), LocalTime.of(14, 0),
                5, "Navidad mañana", CapacityExceptionStatus.INACTIVE, Instant.now(), Instant.now());

        when(repository.findById(exceptionId)).thenReturn(Optional.of(inactive));
        when(repository.findFirstOverlappingActive(storeId, date, LocalTime.of(10, 0), LocalTime.of(14, 0), exceptionId))
                .thenReturn(Optional.empty());
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        CapacityException activated = service.activate(exceptionId, storeId);
        assertEquals(CapacityExceptionStatus.ACTIVE, activated.getStatus());
        verify(repository).acquireDateLock(storeId, date);
    }
}
