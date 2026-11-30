package com.jaldishop.backend.promo.application.service;

import com.jaldishop.backend.promo.application.dto.PublicStorePromoResponse;
import com.jaldishop.backend.promo.domain.repository.PromoCodeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.List;

@Service
@Transactional(readOnly = true)
public class GetPublicStorePromosService {

    private final PromoCodeRepository repository;
    private final Clock clock;

    public GetPublicStorePromosService(PromoCodeRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public List<PublicStorePromoResponse> execute(String slug) {
        if (slug == null || slug.isBlank()) {
            return List.of();
        }
        return repository.findPublicStorePromosBySlug(slug.trim(), clock.instant()).stream()
                .map(PublicStorePromoResponse::fromDomain)
                .toList();
    }
}
