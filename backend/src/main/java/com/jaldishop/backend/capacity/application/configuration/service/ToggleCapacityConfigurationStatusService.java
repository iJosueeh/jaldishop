package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.application.configuration.command.*;

import com.jaldishop.backend.capacity.domain.enums.CapacityConfigurationStatus;
import com.jaldishop.backend.capacity.domain.model.CapacityConfiguration;
import com.jaldishop.backend.capacity.domain.repository.CapacityConfigurationRepository;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@Transactional
public class ToggleCapacityConfigurationStatusService {

    private final CapacityConfigurationRepository repository;
    private final CapacityOverlapValidator overlapValidator;

    public ToggleCapacityConfigurationStatusService(
            CapacityConfigurationRepository repository,
            CapacityOverlapValidator overlapValidator) {
        this.repository = repository;
        this.overlapValidator = overlapValidator;
    }

    public CapacityConfiguration activate(UUID configId, UUID storeId) {
        CapacityConfiguration config = findByIdAndStore(configId, storeId);
        if (config.getStatus() != CapacityConfigurationStatus.ACTIVE) {
            overlapValidator.acquireOrderedDayLocks(storeId, config.getDayOfWeek(), config.getDayOfWeek());
            overlapValidator.validateConfigurationOverlap(
                    storeId,
                    config.getDayOfWeek(),
                    config.getPeriod(),
                    config.getId());
        }
        config.activate();
        return repository.save(config);
    }

    public CapacityConfiguration deactivate(UUID configId, UUID storeId) {
        CapacityConfiguration config = findByIdAndStore(configId, storeId);
        config.deactivate();
        return repository.save(config);
    }

    private CapacityConfiguration findByIdAndStore(UUID configId, UUID storeId) {
        CapacityConfiguration config = repository.findById(configId)
                .orElseThrow(() -> new ResourceNotFoundException("CapacityConfiguration", configId));

        if (!config.getStoreId().equals(storeId)) {
            throw new ResourceNotFoundException("CapacityConfiguration", configId);
        }

        return config;
    }
}
