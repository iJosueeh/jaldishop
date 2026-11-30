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
import com.jaldishop.backend.shared.exception.ConflictException;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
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
class UpdateCapacityExceptionServiceTest {

    @Mock
    private CapacityExceptionRepository repository;

    @Mock
    private CapacityConfigurationRepository configurationRepository;

    private UpdateCapacityExceptionService service;

    private UUID storeId;
    private UUID exceptionId;

    @BeforeEach
    void setUp() {
        CapacityOverlapValidator validator = new CapacityOverlapValidator(configurationRepository, repository);
        service = new UpdateCapacityExceptionService(repository, validator);
        storeId = UUID.randomUUID();
        exceptionId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Actualizar excepción exitosamente excluyendo su propio ID")
    void updateSuccessfully() {
        CapacityException existing = CapacityException.create(
                storeId, LocalDate.of(2026, 1, 1), null, null, 5, "Original");

        when(repository.findById(exceptionId)).thenReturn(Optional.of(existing));
        when(repository.findFirstOverlappingActive(storeId, LocalDate.of(2026, 6, 20), null, null, exceptionId))
                .thenReturn(Optional.empty());
        when(repository.save(any(CapacityException.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        UpdateCapacityExceptionCommand command = new UpdateCapacityExceptionCommand(
                exceptionId, storeId, LocalDate.of(2026, 6, 20), null, null, 15, "Actualizada");

        CapacityException updated = service.execute(command);

        assertEquals(LocalDate.of(2026, 6, 20), updated.getServiceDate());
        assertEquals(15, updated.getExceptionCapacity());
        assertEquals("Actualizada", updated.getReason());
        verify(repository).acquireDateLock(storeId, LocalDate.of(2026, 1, 1));
        verify(repository).acquireDateLock(storeId, LocalDate.of(2026, 6, 20));
    }

    @Test
    @DisplayName("Bloquear actualización cuando el nuevo horario choca con otra excepción activa")
    void throwConflictWhenOverlapsAnotherException() {
        LocalDate date = LocalDate.of(2026, 6, 20);
        CapacityException existing = CapacityException.create(
                storeId, date, LocalTime.of(9, 0), LocalTime.of(12, 0), 5, "Original");
        CapacityException other = CapacityException.create(
                storeId, date, LocalTime.of(13, 0), LocalTime.of(16, 0), 10, "Tarde");

        when(repository.findById(exceptionId)).thenReturn(Optional.of(existing));
        when(repository.findFirstOverlappingActive(
                storeId, date, LocalTime.of(11, 0), LocalTime.of(14, 0), exceptionId))
                .thenReturn(Optional.of(other));

        UpdateCapacityExceptionCommand command = new UpdateCapacityExceptionCommand(
                exceptionId, storeId, date, LocalTime.of(11, 0), LocalTime.of(14, 0), 5, "Original");

        ConflictException ex = assertThrows(ConflictException.class, () -> service.execute(command));
        assertEquals(CapacityErrorCodes.CAPACITY_EXCEPTION_OVERLAP, ex.getCode());
        verify(repository, never()).save(any());
    }

    @Test
    @DisplayName("Lanzar excepción cuando no se encuentra la excepción")
    void throwExceptionWhenNotFound() {
        when(repository.findById(exceptionId)).thenReturn(Optional.empty());

        UpdateCapacityExceptionCommand command = new UpdateCapacityExceptionCommand(
                exceptionId, storeId, LocalDate.of(2026, 1, 1), null, null, 5, null);

        assertThrows(ResourceNotFoundException.class, () -> service.execute(command));
    }

    @Test
    @DisplayName("Lanzar excepción cuando la excepción no pertenece a la tienda")
    void throwExceptionWhenNotFromStore() {
        UUID otherStoreId = UUID.randomUUID();
        CapacityException existing = CapacityException.create(
                otherStoreId, LocalDate.of(2026, 1, 1), null, null, 5, null);

        when(repository.findById(exceptionId)).thenReturn(Optional.of(existing));

        UpdateCapacityExceptionCommand command = new UpdateCapacityExceptionCommand(
                exceptionId, storeId, LocalDate.of(2026, 1, 1), null, null, 5, null);

        assertThrows(ResourceNotFoundException.class, () -> service.execute(command));
    }
}
