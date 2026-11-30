package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.application.configuration.command.*;

import com.jaldishop.backend.capacity.domain.enums.CapacityExceptionStatus;
import com.jaldishop.backend.capacity.domain.model.CapacityException;
import com.jaldishop.backend.capacity.domain.model.CapacityPeriod;
import com.jaldishop.backend.capacity.domain.repository.CapacityExceptionRepository;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class UpdateCapacityExceptionService {

    private final CapacityExceptionRepository repository;
    private final CapacityOverlapValidator overlapValidator;

    public UpdateCapacityExceptionService(
            CapacityExceptionRepository repository,
            CapacityOverlapValidator overlapValidator) {
        this.repository = repository;
        this.overlapValidator = overlapValidator;
    }

    public CapacityException execute(UpdateCapacityExceptionCommand command) {
        CapacityException exception = repository.findById(command.exceptionId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "CAPACITY_EXCEPTION_NOT_FOUND",
                        "No se encontró la excepción de capacidad con el ID especificado."));

        if (!exception.getStoreId().equals(command.storeId())) {
            throw new ResourceNotFoundException(
                    "CAPACITY_EXCEPTION_NOT_FOUND",
                    "La excepción de capacidad no pertenece a esta tienda.");
        }

        CapacityPeriod newPeriod = CapacityPeriod.of(command.startTime(), command.endTime());

        if (exception.getStatus() == CapacityExceptionStatus.ACTIVE) {
            overlapValidator.acquireOrderedDateLocks(
                    command.storeId(),
                    exception.getServiceDate(),
                    command.serviceDate());
            overlapValidator.validateExceptionOverlap(
                    command.storeId(),
                    command.serviceDate(),
                    newPeriod,
                    command.exceptionId());
        }

        exception.update(command.serviceDate(), newPeriod,
                command.exceptionCapacity(), command.reason());

        return repository.save(exception);
    }
}
