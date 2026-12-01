package com.jaldishop.backend.claimsbook.application.port;

import java.util.Optional;
import java.util.UUID;

public interface OrderReferenceLookup {

    Optional<OrderRef> findByOrderNumber(String orderNumber);

    record OrderRef(UUID orderId, UUID storeId, String storeName) {}
}
