package com.jaldishop.backend.shared.infrastructure.revalidation;

import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Component
public class MarketplaceRevalidationListener {

    private static final Logger log = LoggerFactory.getLogger(MarketplaceRevalidationListener.class);
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(8);
    private static final int MAX_ATTEMPTS = 2;
    private static final long DEFAULT_RETRY_DELAY_MS = 1000L;

    private final String revalidateUrl;
    private final String revalidateSecret;
    private final HttpClient httpClient;
    private final ExecutorService executor;
    private final long retryDelayMs;

    @Autowired
    public MarketplaceRevalidationListener(
            @Value("${app.marketplace.revalidate-url:}") String revalidateUrl,
            @Value("${app.marketplace.revalidate-secret:}") String revalidateSecret
    ) {
        this(
                revalidateUrl,
                revalidateSecret,
                HttpClient.newBuilder().connectTimeout(CONNECT_TIMEOUT).build(),
                Executors.newFixedThreadPool(2, runnable -> {
                    Thread t = new Thread(runnable, "marketplace-revalidate");
                    t.setDaemon(true);
                    return t;
                }),
                DEFAULT_RETRY_DELAY_MS
        );
    }

    MarketplaceRevalidationListener(
            String revalidateUrl,
            String revalidateSecret,
            HttpClient httpClient,
            ExecutorService executor
    ) {
        this(revalidateUrl, revalidateSecret, httpClient, executor, DEFAULT_RETRY_DELAY_MS);
    }

    MarketplaceRevalidationListener(
            String revalidateUrl,
            String revalidateSecret,
            HttpClient httpClient,
            ExecutorService executor,
            long retryDelayMs
    ) {
        this.revalidateUrl = revalidateUrl != null ? revalidateUrl.trim() : "";
        this.revalidateSecret = revalidateSecret != null ? revalidateSecret.trim() : "";
        this.httpClient = httpClient;
        this.executor = executor;
        this.retryDelayMs = Math.max(0L, retryDelayMs);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onRevalidationEvent(MarketplaceRevalidationEvent event) {
        if (event == null || revalidateUrl.isEmpty() || revalidateSecret.isEmpty()) {
            return;
        }
        CompletableFuture.runAsync(() -> dispatch(event), executor);
    }

    void dispatch(MarketplaceRevalidationEvent event) {
        String json = toJson(event);
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(revalidateUrl))
                .timeout(REQUEST_TIMEOUT)
                .header("Content-Type", "application/json")
                .header("x-revalidate-secret", revalidateSecret)
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();

        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
                int status = response.statusCode();
                if (status < 400) {
                    return;
                }
                if (status < 500 || attempt == MAX_ATTEMPTS) {
                    log.warn("Marketplace revalidation returned HTTP {} for event {}", status, event.type());
                    return;
                }
                log.warn("Marketplace revalidation returned HTTP {} for event {}, retrying...", status, event.type());
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                log.warn("Marketplace revalidation interrupted for event {}", event.type());
                return;
            } catch (IOException ex) {
                if (attempt == MAX_ATTEMPTS) {
                    log.warn("Marketplace revalidation failed for event {} after {} attempts: {}",
                            event.type(), MAX_ATTEMPTS, ex.getMessage());
                    return;
                }
                log.warn("Marketplace revalidation attempt {} failed for event {}: {}, retrying...",
                        attempt, event.type(), ex.getMessage());
            } catch (Exception ex) {
                log.warn("Marketplace revalidation failed for event {}: {}", event.type(), ex.getMessage());
                return;
            }

            if (retryDelayMs > 0) {
                try {
                    Thread.sleep(retryDelayMs);
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                    return;
                }
            }
        }
    }

    private static String toJson(MarketplaceRevalidationEvent event) {
        StringBuilder sb = new StringBuilder("{\"type\":\"").append(escapeJson(event.type().name())).append("\"");
        if (event.storeId() != null) {
            sb.append(",\"storeId\":\"").append(escapeJson(event.storeId().toString())).append("\"");
        }
        if (event.storeSlug() != null && !event.storeSlug().isBlank()) {
            sb.append(",\"storeSlug\":\"").append(escapeJson(event.storeSlug())).append("\"");
        }
        if (event.productSlug() != null && !event.productSlug().isBlank()) {
            sb.append(",\"productSlug\":\"").append(escapeJson(event.productSlug())).append("\"");
        }
        sb.append("}");
        return sb.toString();
    }

    private static String escapeJson(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    @PreDestroy
    void shutdown() {
        executor.shutdown();
    }
}
