package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.domain.model.*;
import com.jaldishop.backend.capacity.domain.enums.*;
import com.jaldishop.backend.capacity.domain.repository.*;
import com.jaldishop.backend.capacity.application.availability.query.*;
import com.jaldishop.backend.capacity.application.availability.result.*;
import com.jaldishop.backend.capacity.application.availability.service.*;
import com.jaldishop.backend.capacity.application.configuration.command.*;
import com.jaldishop.backend.capacity.application.configuration.service.*;
import com.jaldishop.backend.capacity.application.reservation.command.*;
import com.jaldishop.backend.capacity.application.reservation.service.*;

import com.jaldishop.backend.capacity.domain.CapacityErrorCodes;
import com.jaldishop.backend.capacity.domain.model.CapacityConfiguration;
import com.jaldishop.backend.capacity.domain.repository.CapacityConfigurationRepository;
import com.jaldishop.backend.capacity.domain.repository.CapacityExceptionRepository;
import com.jaldishop.backend.capacity.domain.enums.CapacityConfigurationStatus;
import com.jaldishop.backend.shared.exception.ConflictException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CreateCapacityConfigurationServiceTest {

    @Mock
    private CapacityConfigurationRepository repository;

    @Mock
    private CapacityExceptionRepository exceptionRepository;

    private CreateCapacityConfigurationService service;

    private UUID storeId;

    @BeforeEach
    void setUp() {
        CapacityOverlapValidator validator = new CapacityOverlapValidator(repository, exceptionRepository);
        service = new CreateCapacityConfigurationService(repository, validator);
        storeId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Crear configuración full day exitosamente cuando no hay conflictos")
    void createFullDaySuccessfully() {
        CreateCapacityConfigurationCommand command = new CreateCapacityConfigurationCommand(
                storeId, 1, null, null, 10);

        when(repository.findFirstOverlappingActive(storeId, 1, null, null, null))
                .thenReturn(Optional.empty());
        when(repository.save(any(CapacityConfiguration.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        CapacityConfiguration config = service.execute(command);

        assertNotNull(config);
        assertEquals(storeId, config.getStoreId());
        assertEquals(1, config.getDayOfWeek());
        assertNull(config.getStartTime());
        assertEquals(10, config.getMaxCapacity());
        assertEquals(CapacityConfigurationStatus.ACTIVE, config.getStatus());
        verify(repository).acquireDayLock(storeId, 1);
        verify(repository).save(any(CapacityConfiguration.class));
    }

    @Test
    @DisplayName("Crear configuración con franja horaria exitosamente (incluyendo contiguas)")
    void createTimeSlotSuccessfully() {
        CreateCapacityConfigurationCommand command = new CreateCapacityConfigurationCommand(
                storeId, 3, LocalTime.of(12, 0), LocalTime.of(15, 0), 20);

        when(repository.findFirstOverlappingActive(
                storeId, 3, LocalTime.of(12, 0), LocalTime.of(15, 0), null))
                .thenReturn(Optional.empty());
        when(repository.save(any(CapacityConfiguration.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        CapacityConfiguration config = service.execute(command);

        assertNotNull(config);
        assertEquals(3, config.getDayOfWeek());
        assertEquals(LocalTime.of(12, 0), config.getStartTime());
        assertEquals(LocalTime.of(15, 0), config.getEndTime());
    }

    @Test
    @DisplayName("Lanzar ConflictException 409 cuando hay solapamiento de franjas")
    void throwExceptionWhenOverlap() {
        CreateCapacityConfigurationCommand command = new CreateCapacityConfigurationCommand(
                storeId, 3, LocalTime.of(9, 0), LocalTime.of(17, 0), 20);
        CapacityConfiguration existing = CapacityConfiguration.create(
                storeId, 3, LocalTime.of(10, 0), LocalTime.of(12, 0), 10);

        when(repository.findFirstOverlappingActive(
                storeId, 3, LocalTime.of(9, 0), LocalTime.of(17, 0), null))
                .thenReturn(Optional.of(existing));

        ConflictException exception = assertThrows(ConflictException.class,
                () -> service.execute(command));

        assertEquals(CapacityErrorCodes.CAPACITY_SLOT_OVERLAP, exception.getCode());
        assertTrue(exception.getMessage().contains("10:00 - 12:00"));
        verify(repository, never()).save(any());
    }

    @Test
    @DisplayName("Bloquear configuración full day si ya existe franja activa ese día")
    void blockFullDayWhenSlotExists() {
        CreateCapacityConfigurationCommand command = new CreateCapacityConfigurationCommand(
                storeId, 0, null, null, 5);
        CapacityConfiguration existing = CapacityConfiguration.create(
                storeId, 0, LocalTime.of(9, 0), LocalTime.of(12, 0), 10);

        when(repository.findFirstOverlappingActive(storeId, 0, null, null, null))
                .thenReturn(Optional.of(existing));

        ConflictException exception = assertThrows(ConflictException.class,
                () -> service.execute(command));

        assertEquals(CapacityErrorCodes.CAPACITY_SLOT_OVERLAP, exception.getCode());
        verify(repository, never()).save(any());
    }
}
