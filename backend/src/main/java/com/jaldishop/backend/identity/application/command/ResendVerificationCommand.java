package com.jaldishop.backend.identity.application.command;

public record ResendVerificationCommand(String email, String origin) {
    public ResendVerificationCommand(String email) {
        this(email, null);
    }
}
