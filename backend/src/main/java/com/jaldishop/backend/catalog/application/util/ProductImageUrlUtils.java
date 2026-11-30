package com.jaldishop.backend.catalog.application.util;

import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Normaliza y valida URLs de galería de productos en la frontera de aplicación.
 */
public final class ProductImageUrlUtils {

    public static final int MAX_IMAGES = 5;
    public static final int MAX_URL_LENGTH = 2048;

    private ProductImageUrlUtils() {
    }

    /**
     * Resuelve la lista ordenada de URLs válidas.
     * - Si {@code images != null}: valida cada URL (máx 5, http/https) y retorna la lista (posiblemente vacía si se borraron todas).
     * - Si {@code images == null}: modo legado; si {@code fallbackImageUrl} tiene valor válido, retorna lista de 1 elemento; si no, retorna {@code null} (sin cambios en tabla intermedia).
     */
    public static List<String> resolveForPersistence(List<String> images, String fallbackImageUrl) {
        if (images != null) {
            Set<String> unique = new LinkedHashSet<>();
            for (String raw : images) {
                if (raw == null || raw.isBlank()) {
                    continue;
                }
                String clean = validateHttpUrl(raw.trim());
                unique.add(clean);
            }
            if (unique.size() > MAX_IMAGES) {
                throw new IllegalArgumentException("Máximo " + MAX_IMAGES + " imágenes por producto");
            }
            return new ArrayList<>(unique);
        }

        if (fallbackImageUrl != null && !fallbackImageUrl.isBlank()) {
            return List.of(validateHttpUrl(fallbackImageUrl.trim()));
        }

        return null;
    }

    public static String validateHttpUrl(String url) {
        if (url.length() > MAX_URL_LENGTH) {
            throw new IllegalArgumentException("La URL de imagen excede el límite permitido");
        }
        try {
            URI uri = URI.create(url);
            String scheme = uri.getScheme();
            if (scheme == null || (!scheme.equalsIgnoreCase("http") && !scheme.equalsIgnoreCase("https"))) {
                throw new IllegalArgumentException("La URL de imagen debe usar protocolo http o https");
            }
            if (uri.getHost() == null || uri.getHost().isBlank()) {
                throw new IllegalArgumentException("La URL de imagen no contiene un host válido");
            }
            return url;
        } catch (IllegalArgumentException ex) {
            if (ex.getMessage() != null && ex.getMessage().startsWith("La URL de imagen")) {
                throw ex;
            }
            throw new IllegalArgumentException("Formato de URL de imagen inválido");
        }
    }
}
