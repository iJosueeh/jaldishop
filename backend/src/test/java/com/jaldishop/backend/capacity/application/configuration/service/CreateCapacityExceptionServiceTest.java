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
import com.jaldishop.backend.capacity.domain.model.CapacityException;
import com.jaldishop.backend.capacity.domain.repository.CapacityConfigurationRepository;
import com.jaldishop.backend.capacity.domain.repository.CapacityExceptionRepository;
import com.jaldishop.backend.capacity.domain.enums.CapacityExceptionStatus;
import com.jaldishop.backend.shared.exception.ConflictException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CreateCapacityExceptionServiceTest {

    @Mock
    private CapacityExceptionRepository repository;

    @Mock
    private CapacityConfigurationRepository configurationRepository;

    private CreateCapacityExceptionService service;

    private UUID storeId;

    @BeforeEach
    void setUp() {
        CapacityOverlapValidator validator = new CapacityOverlapValidator(configurationRepository, repository);
        service = new CreateCapacityExceptionService(repository, validator);
        storeId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Crear excepción full day exitosamente")
    void createFullDaySuccessfully() {
        LocalDate date = LocalDate.of(2026, 12, 25);
        CreateCapacityExceptionCommand command = new CreateCapacityExceptionCommand(
                storeId, date, null, null, 0, "Navidad");

        when(repository.findFirstOverlappingActive(storeId, date, null, null, null))
                .thenReturn(Optional.empty());
        when(repository.save(any(CapacityException.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        CapacityException exception = service.execute(command);

        assertNotNull(exception);
        assertEquals(storeId, exception.getStoreId());
        assertEquals(date, exception.getServiceDate());
        assertEquals(0, exception.getExceptionCapacity());
        assertEquals(CapacityExceptionStatus.ACTIVE, exception.getStatus());
        verify(repository).acquireDateLock(storeId, date);
        verify(repository).save(any(CapacityException.class));
    }

    @Test
    @DisplayName("Crear excepción con franja horaria exitosamente")
    void createTimeSlotSuccessfully() {
        LocalDate date = LocalDate.of(2026, 7, 15);
        CreateCapacityExceptionCommand command = new CreateCapacityExceptionCommand(
                storeId, date, LocalTime.of(10, 0), LocalTime.of(14, 0), 5, null);

        when(repository.findFirstOverlappingActive(storeId, date, LocalTime.of(10, 0), LocalTime.of(14, 0), null))
                .thenReturn(Optional.empty());
        when(repository.save(any(CapacityException.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        CapacityException exception = service.execute(command);

        assertNotNull(exception);
        assertEquals(date, exception.getServiceDate());
        assertEquals(LocalTime.of(10, 0), exception.getStartTime());
        assertEquals(LocalTime.of(14, 0), exception.getEndTime());
        assertEquals(5, exception.getExceptionCapacity());
    }

    @Test
    @DisplayName("Bloquear excepción si existe cierre de día completo activo en esa fecha")
    void throwConflictWhenFullDayClosureExists() {
        LocalDate date = LocalDate.of(2026, 12, 25);
        CreateCapacityExceptionCommand command = new CreateCapacityExceptionCommand(
                storeId, date, LocalTime.of(10, 0), LocalTime.of(14, 0), 5, "Turno especial");
        CapacityException closure = CapacityException.create(storeId, date, null, null, 0, "Feriado");

        when(repository.findFirstOverlappingActive(storeId, date, LocalTime.of(10, 0), LocalTime.of(14, 0), null))
                .thenReturn(Optional.of(closure));

        ConflictException ex = assertThrows(ConflictException.class, () -> service.execute(command));
        assertEquals(CapacityErrorCodes.CAPACITY_EXCEPTION_OVERLAP, ex.getCode());
        verify(repository, never()).save(any());
    }
}
