package com.jaldishop.backend.claimsbook.application.port;

import com.jaldishop.backend.claimsbook.domain.model.ClaimRecord;

public interface ClaimsBookMail {

    void sendConsumerConfirmation(ClaimRecord claim);

    void sendInternalNotification(ClaimRecord claim);

    void sendOfficialResponse(ClaimRecord claim);
}
