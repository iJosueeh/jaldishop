package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.application.configuration.command.UpdateCapacityConfigurationCommand;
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
import org.mockito.InOrder;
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
class UpdateCapacityConfigurationServiceTest {

    @Mock
    private CapacityConfigurationRepository repository;

    @Mock
    private CapacityExceptionRepository exceptionRepository;

    private UpdateCapacityConfigurationService service;
    private UUID storeId;
    private UUID configId;

    @BeforeEach
    void setUp() {
        CapacityOverlapValidator validator = new CapacityOverlapValidator(repository, exceptionRepository);
        service = new UpdateCapacityConfigurationService(repository, validator);
        storeId = UUID.randomUUID();
        configId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Actualizar franja propia exitosamente excluyendo su ID y ordenando locks")
    void updateOwnSlotSuccessfully() {
        CapacityConfiguration existing = CapacityConfiguration.reconstitute(
                configId, storeId, 5, LocalTime.of(9, 0), LocalTime.of(12, 0),
                10, CapacityConfigurationStatus.ACTIVE, Instant.now(), Instant.now());

        when(repository.findById(configId)).thenReturn(Optional.of(existing));
        when(repository.findFirstOverlappingActive(storeId, 2, LocalTime.of(9, 0), LocalTime.of(13, 0), configId))
                .thenReturn(Optional.empty());
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        UpdateCapacityConfigurationCommand cmd = new UpdateCapacityConfigurationCommand(
                configId, storeId, 2, LocalTime.of(9, 0), LocalTime.of(13, 0), 15);

        CapacityConfiguration updated = service.execute(cmd);

        assertEquals(2, updated.getDayOfWeek());
        assertEquals(LocalTime.of(13, 0), updated.getEndTime());
        InOrder order = inOrder(repository);
        order.verify(repository).acquireDayLock(storeId, 2);
        order.verify(repository).acquireDayLock(storeId, 5);
    }

    @Test
    @DisplayName("Bloquear actualización si choca con otra franja activa")
    void throwConflictWhenOverlapsOtherSlot() {
        CapacityConfiguration existing = CapacityConfiguration.reconstitute(
                configId, storeId, 1, LocalTime.of(9, 0), LocalTime.of(12, 0),
                10, CapacityConfigurationStatus.ACTIVE, Instant.now(), Instant.now());
        CapacityConfiguration other = CapacityConfiguration.create(
                storeId, 1, LocalTime.of(12, 0), LocalTime.of(15, 0), 8);

        when(repository.findById(configId)).thenReturn(Optional.of(existing));
        when(repository.findFirstOverlappingActive(storeId, 1, LocalTime.of(11, 0), LocalTime.of(14, 0), configId))
                .thenReturn(Optional.of(other));

        UpdateCapacityConfigurationCommand cmd = new UpdateCapacityConfigurationCommand(
                configId, storeId, 1, LocalTime.of(11, 0), LocalTime.of(14, 0), 10);

        ConflictException ex = assertThrows(ConflictException.class, () -> service.execute(cmd));
        assertEquals(CapacityErrorCodes.CAPACITY_SLOT_OVERLAP, ex.getCode());
        verify(repository, never()).save(any());
    }
}
