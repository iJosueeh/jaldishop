package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.application.configuration.command.*;

import com.jaldishop.backend.capacity.domain.model.CapacityConfiguration;
import com.jaldishop.backend.capacity.domain.model.CapacityPeriod;
import com.jaldishop.backend.capacity.domain.repository.CapacityConfigurationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class CreateCapacityConfigurationService {

    private final CapacityConfigurationRepository repository;
    private final CapacityOverlapValidator overlapValidator;

    public CreateCapacityConfigurationService(
            CapacityConfigurationRepository repository,
            CapacityOverlapValidator overlapValidator) {
        this.repository = repository;
        this.overlapValidator = overlapValidator;
    }

    public CapacityConfiguration execute(CreateCapacityConfigurationCommand command) {
        CapacityPeriod period = CapacityPeriod.of(command.startTime(), command.endTime());

        overlapValidator.acquireOrderedDayLocks(command.storeId(), command.dayOfWeek(), command.dayOfWeek());
        overlapValidator.validateConfigurationOverlap(command.storeId(), command.dayOfWeek(), period, null);

        CapacityConfiguration config = CapacityConfiguration.create(
                command.storeId(),
                command.dayOfWeek(),
                period,
                command.maxCapacity());

        return repository.save(config);
    }
}
