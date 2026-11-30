package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.domain.CapacityErrorCodes;
import com.jaldishop.backend.capacity.domain.enums.CapacityConfigurationStatus;
import com.jaldishop.backend.capacity.domain.model.CapacityConfiguration;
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
import java.time.LocalTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ToggleCapacityConfigurationStatusServiceTest {

    @Mock
    private CapacityConfigurationRepository repository;

    @Mock
    private CapacityExceptionRepository exceptionRepository;

    private ToggleCapacityConfigurationStatusService service;
    private UUID storeId;
    private UUID configId;

    @BeforeEach
    void setUp() {
        CapacityOverlapValidator validator = new CapacityOverlapValidator(repository, exceptionRepository);
        service = new ToggleCapacityConfigurationStatusService(repository, validator);
        storeId = UUID.randomUUID();
        configId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Bloquear reactivación cuando la franja ahora choca con una activa")
    void blockReactivationWhenOverlapsActiveSlot() {
        CapacityConfiguration inactive = CapacityConfiguration.reconstitute(
                configId, storeId, 1, LocalTime.of(9, 0), LocalTime.of(12, 0),
                10, CapacityConfigurationStatus.INACTIVE, Instant.now(), Instant.now());
        CapacityConfiguration activeConflict = CapacityConfiguration.create(
                storeId, 1, LocalTime.of(10, 0), LocalTime.of(11, 0), 5);

        when(repository.findById(configId)).thenReturn(Optional.of(inactive));
        when(repository.findFirstOverlappingActive(storeId, 1, LocalTime.of(9, 0), LocalTime.of(12, 0), configId))
                .thenReturn(Optional.of(activeConflict));

        ConflictException ex = assertThrows(ConflictException.class, () -> service.activate(configId, storeId));
        assertEquals(CapacityErrorCodes.CAPACITY_SLOT_OVERLAP, ex.getCode());
        verify(repository, never()).save(any());
    }

    @Test
    @DisplayName("Permitir reactivación cuando no hay solapamiento")
    void allowReactivationWhenNoOverlap() {
        CapacityConfiguration inactive = CapacityConfiguration.reconstitute(
                configId, storeId, 1, LocalTime.of(9, 0), LocalTime.of(12, 0),
                10, CapacityConfigurationStatus.INACTIVE, Instant.now(), Instant.now());

        when(repository.findById(configId)).thenReturn(Optional.of(inactive));
        when(repository.findFirstOverlappingActive(storeId, 1, LocalTime.of(9, 0), LocalTime.of(12, 0), configId))
                .thenReturn(Optional.empty());
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        CapacityConfiguration activated = service.activate(configId, storeId);
        assertEquals(CapacityConfigurationStatus.ACTIVE, activated.getStatus());
        verify(repository).acquireDayLock(storeId, 1);
    }
}
