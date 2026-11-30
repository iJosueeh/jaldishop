package com.jaldishop.backend.shared.domain;

/**
 * Origen de las coordenadas geográficas capturadas para una dirección o tienda.
 */
public enum LocationSource {
    GPS,
    MAP_PIN,
    GEOCODING_SEARCH,
    MANUAL,
    LEGACY
}
