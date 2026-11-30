package com.jaldishop.backend.shared.infrastructure.revalidation;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class MarketplaceRevalidationListenerTest {

    @Test
    void doesNothingWhenUrlOrSecretIsBlank() {
        HttpClient httpClient = mock(HttpClient.class);
        ExecutorService executor = Executors.newSingleThreadExecutor();
        try {
            MarketplaceRevalidationListener listener = new MarketplaceRevalidationListener(
                    "", "", httpClient, executor
            );
            listener.onRevalidationEvent(MarketplaceRevalidationEvent.storeUpdated(UUID.randomUUID(), "mi-tienda"));
            verifyNoInteractions(httpClient);
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void dispatchesPostWithSecretHeader() throws Exception {
        HttpClient httpClient = mock(HttpClient.class);
        HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200);
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);

        ExecutorService directExecutor = Executors.newSingleThreadExecutor();
        try {
            MarketplaceRevalidationListener listener = new MarketplaceRevalidationListener(
                    "http://localhost:3000/api/internal/revalidate",
                    "super-secret",
                    httpClient,
                    directExecutor
            );

            listener.dispatch(MarketplaceRevalidationEvent.productUpdated(
                    UUID.fromString("11111111-1111-1111-1111-111111111111"),
                    "mi-tienda",
                    "torta-chocolate"
            ));

            verify(httpClient, times(1)).send(
                    argThat(req ->
                            req.method().equals("POST")
                                    && req.uri().toString().equals("http://localhost:3000/api/internal/revalidate")
                                    && req.headers().firstValue("x-revalidate-secret").orElse("").equals("super-secret")
                    ),
                    any(HttpResponse.BodyHandler.class)
            );
        } finally {
            directExecutor.shutdownNow();
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void retriesOnceOnIoExceptionAndSucceeds() throws Exception {
        HttpClient httpClient = mock(HttpClient.class);
        HttpResponse<String> okResponse = mock(HttpResponse.class);
        when(okResponse.statusCode()).thenReturn(200);
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenThrow(new IOException("timeout"))
                .thenReturn(okResponse);

        ExecutorService directExecutor = Executors.newSingleThreadExecutor();
        try {
            MarketplaceRevalidationListener listener = new MarketplaceRevalidationListener(
                    "http://localhost:3000/api/internal/revalidate",
                    "super-secret",
                    httpClient,
                    directExecutor,
                    0L
            );

            listener.dispatch(MarketplaceRevalidationEvent.storeUpdated(UUID.randomUUID(), "mi-tienda"));

            verify(httpClient, times(2)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        } finally {
            directExecutor.shutdownNow();
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void doesNotRetryOn4xxClientError() throws Exception {
        HttpClient httpClient = mock(HttpClient.class);
        HttpResponse<String> unauthorized = mock(HttpResponse.class);
        when(unauthorized.statusCode()).thenReturn(401);
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(unauthorized);

        ExecutorService directExecutor = Executors.newSingleThreadExecutor();
        try {
            MarketplaceRevalidationListener listener = new MarketplaceRevalidationListener(
                    "http://localhost:3000/api/internal/revalidate",
                    "wrong-secret",
                    httpClient,
                    directExecutor,
                    0L
            );

            listener.dispatch(MarketplaceRevalidationEvent.storeUpdated(UUID.randomUUID(), "mi-tienda"));

            verify(httpClient, times(1)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        } finally {
            directExecutor.shutdownNow();
        }
    }
}
