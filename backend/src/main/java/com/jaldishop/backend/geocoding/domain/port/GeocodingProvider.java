package com.jaldishop.backend.geocoding.domain.port;

import com.jaldishop.backend.geocoding.domain.model.GeocodingResult;

import java.util.List;
import java.util.Optional;

public interface GeocodingProvider {

    List<GeocodingResult> search(String normalizedQuery, double biasLat, double biasLon);

    Optional<GeocodingResult> reverse(double latitude, double longitude);
}
