package com.jaldishop.backend.capacity.application.configuration.service;

import com.jaldishop.backend.capacity.application.configuration.command.*;

import com.jaldishop.backend.capacity.domain.enums.CapacityExceptionStatus;
import com.jaldishop.backend.capacity.domain.model.CapacityException;
import com.jaldishop.backend.capacity.domain.repository.CapacityExceptionRepository;
import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@Transactional
public class ToggleCapacityExceptionStatusService {

    private final CapacityExceptionRepository repository;
    private final CapacityOverlapValidator overlapValidator;

    public ToggleCapacityExceptionStatusService(
            CapacityExceptionRepository repository,
            CapacityOverlapValidator overlapValidator) {
        this.repository = repository;
        this.overlapValidator = overlapValidator;
    }

    public CapacityException activate(UUID exceptionId, UUID storeId) {
        CapacityException exception = findByIdAndStore(exceptionId, storeId);
        if (exception.getStatus() != CapacityExceptionStatus.ACTIVE) {
            overlapValidator.acquireOrderedDateLocks(
                    storeId,
                    exception.getServiceDate(),
                    exception.getServiceDate());
            overlapValidator.validateExceptionOverlap(
                    storeId,
                    exception.getServiceDate(),
                    exception.getPeriod(),
                    exception.getId());
        }
        exception.activate();
        return repository.save(exception);
    }

    public CapacityException deactivate(UUID exceptionId, UUID storeId) {
        CapacityException exception = findByIdAndStore(exceptionId, storeId);
        exception.deactivate();
        return repository.save(exception);
    }

    private CapacityException findByIdAndStore(UUID exceptionId, UUID storeId) {
        CapacityException exception = repository.findById(exceptionId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "CAPACITY_EXCEPTION_NOT_FOUND",
                        "No se encontró la excepción de capacidad con el ID especificado."));
        if (!exception.getStoreId().equals(storeId)) {
            throw new ResourceNotFoundException(
                    "CAPACITY_EXCEPTION_NOT_FOUND",
                    "La excepción de capacidad no pertenece a esta tienda.");
        }
        return exception;
    }
}
