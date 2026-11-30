package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.application.configuration.command.*;

import com.jaldishop.backend.capacity.domain.enums.CapacityConfigurationStatus;
import com.jaldishop.backend.capacity.domain.model.CapacityConfiguration;
import com.jaldishop.backend.capacity.domain.model.CapacityPeriod;
import com.jaldishop.backend.capacity.domain.repository.CapacityConfigurationRepository;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class UpdateCapacityConfigurationService {

    private final CapacityConfigurationRepository repository;
    private final CapacityOverlapValidator overlapValidator;

    public UpdateCapacityConfigurationService(
            CapacityConfigurationRepository repository,
            CapacityOverlapValidator overlapValidator) {
        this.repository = repository;
        this.overlapValidator = overlapValidator;
    }

    public CapacityConfiguration execute(UpdateCapacityConfigurationCommand command) {
        CapacityConfiguration config = repository.findById(command.configId())
                .orElseThrow(() -> new ResourceNotFoundException("CapacityConfiguration", command.configId()));

        if (!config.getStoreId().equals(command.storeId())) {
            throw new ResourceNotFoundException("CapacityConfiguration", command.configId());
        }

        CapacityPeriod newPeriod = CapacityPeriod.of(command.startTime(), command.endTime());

        if (config.getStatus() == CapacityConfigurationStatus.ACTIVE) {
            overlapValidator.acquireOrderedDayLocks(command.storeId(), config.getDayOfWeek(), command.dayOfWeek());
            overlapValidator.validateConfigurationOverlap(
                    command.storeId(),
                    command.dayOfWeek(),
                    newPeriod,
                    command.configId());
        }

        config.update(command.dayOfWeek(), newPeriod, command.maxCapacity());
        return repository.save(config);
    }
}
