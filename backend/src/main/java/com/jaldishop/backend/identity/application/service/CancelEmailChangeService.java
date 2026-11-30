package com.jaldishop.backend.identity.application.service;

import com.jaldishop.backend.identity.application.port.EmailChangeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class CancelEmailChangeService {

    private final EmailChangeRepository emailChangeRepository;

    public CancelEmailChangeService(EmailChangeRepository emailChangeRepository) {
        this.emailChangeRepository = emailChangeRepository;
    }

    @Transactional
    public void execute(UUID userId) {
        emailChangeRepository.deleteByUserId(userId);
    }
}
