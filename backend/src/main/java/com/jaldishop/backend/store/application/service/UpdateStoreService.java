package com.jaldishop.backend.store.application.service;

import com.jaldishop.backend.store.application.command.UpdateStoreCommand;
import com.jaldishop.backend.store.domain.model.StoreCategory;
import com.jaldishop.backend.store.domain.repository.StoreCategoryRepository;

import com.jaldishop.backend.shared.exception.ResourceNotFoundException;
import com.jaldishop.backend.shared.infrastructure.revalidation.MarketplaceRevalidationEvent;
import com.jaldishop.backend.store.domain.model.Store;
import com.jaldishop.backend.store.domain.repository.StoreRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class UpdateStoreService {

    private final StoreRepository storeRepository;
    private final ApplicationEventPublisher eventPublisher;

    public UpdateStoreService(StoreRepository storeRepository) {
        this(storeRepository, null);
    }

    @Autowired
    public UpdateStoreService(StoreRepository storeRepository, ApplicationEventPublisher eventPublisher) {
        this.storeRepository = storeRepository;
        this.eventPublisher = eventPublisher;
    }

    public Store execute(UpdateStoreCommand command) {
        Store store =  storeRepository.findByMerchantUserId(command.merchantUserId())
                .orElseThrow(() -> new ResourceNotFoundException("STORE_NOT_FOUND", "No se encontró una tienda para este comerciante."));

        store.update(
                command.name(),
                command.description(),
                command.contactPhone(),
                command.address(),
                command.addressReference(),
                command.latitude(),
                command.longitude(),
                command.pickupEnabled(),
                command.deliveryEnabled(),
                command.deliveryFeeAmount(),
                command.deliveryFeeCurrency(),
                command.taxRate(),
                command.logoUrl(),
                command.bannerUrl(),
                command.instagramUrl(),
                command.facebookUrl(),
                command.whatsappNumber(),
                command.categoryIds()
        );

        Store saved = storeRepository.save(store);
        if (eventPublisher != null) {
            eventPublisher.publishEvent(MarketplaceRevalidationEvent.storeUpdated(saved.getId(), saved.getSlug()));
        }
        return saved;
    }

}
