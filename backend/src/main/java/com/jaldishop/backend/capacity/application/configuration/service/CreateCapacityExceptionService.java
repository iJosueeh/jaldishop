package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.application.configuration.command.*;

import com.jaldishop.backend.capacity.domain.model.CapacityException;
import com.jaldishop.backend.capacity.domain.model.CapacityPeriod;
import com.jaldishop.backend.capacity.domain.repository.CapacityExceptionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class CreateCapacityExceptionService {

    private final CapacityExceptionRepository repository;
    private final CapacityOverlapValidator overlapValidator;

    public CreateCapacityExceptionService(
            CapacityExceptionRepository repository,
            CapacityOverlapValidator overlapValidator) {
        this.repository = repository;
        this.overlapValidator = overlapValidator;
    }

    public CapacityException execute(CreateCapacityExceptionCommand command) {
        CapacityPeriod period = CapacityPeriod.of(command.startTime(), command.endTime());

        overlapValidator.acquireOrderedDateLocks(command.storeId(), command.serviceDate(), command.serviceDate());
        overlapValidator.validateExceptionOverlap(command.storeId(), command.serviceDate(), period, null);

        CapacityException exception = CapacityException.create(
                command.storeId(), command.serviceDate(),
                period,
                command.exceptionCapacity(), command.reason());

        return repository.save(exception);
    }
}
