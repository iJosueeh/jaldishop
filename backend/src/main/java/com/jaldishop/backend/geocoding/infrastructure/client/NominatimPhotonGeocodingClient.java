package com.jaldishop.backend.geocoding.infrastructure.client;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.jaldishop.backend.geocoding.domain.model.GeocodingResult;
import com.jaldishop.backend.geocoding.domain.port.GeocodingProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

@Component
public class NominatimPhotonGeocodingClient implements GeocodingProvider {

    private static final Logger log = LoggerFactory.getLogger(NominatimPhotonGeocodingClient.class);

    private static final String USER_AGENT = "JaldiShop/1.0 (https://jaldishop.pe)";
    private static final String PERU_BBOX = "-81.4,-18.4,-68.6,-0.03";
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(2);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(4);
    private static final long NOMINATIM_MIN_INTERVAL_MS = 1050L;
    private static final Pattern POSTAL_CODE_PATTERN = Pattern.compile("^\\d{4,6}$");

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;
    private final Object nominatimLock = new Object();
    private long lastNominatimCallMs = 0L;

    public NominatimPhotonGeocodingClient(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(CONNECT_TIMEOUT)
                .build();
    }

    @Override
    public List<GeocodingResult> search(String normalizedQuery, double biasLat, double biasLon) {
        String encoded = URLEncoder.encode(normalizedQuery, StandardCharsets.UTF_8);

        // 1. Primario: Photon acotado a bbox de Perú
        String photonUrl = String.format(
                Locale.US,
                "https://photon.komoot.io/api/?q=%s&limit=6&lat=%.6f&lon=%.6f&bbox=%s&lang=es",
                encoded, biasLat, biasLon, PERU_BBOX
        );
        List<GeocodingResult> photonResults = fetchPhoton(photonUrl);
        if (!photonResults.isEmpty()) {
            return photonResults;
        }

        // 2. Fallback: Nominatim acotado a Perú (countrycodes=pe)
        String nominatimUrl = String.format(
                Locale.US,
                "https://nominatim.openstreetmap.org/search?format=json&q=%s&countrycodes=pe&limit=6&addressdetails=1&accept-language=es",
                encoded
        );
        List<GeocodingResult> nominatimResults = fetchNominatimSearch(nominatimUrl);
        if (!nominatimResults.isEmpty()) {
            return nominatimResults;
        }

        // 3. Fallback sin numeración de puerta o kilómetro si la dirección exacta no figura en OSM
        String withoutNumbers = normalizedQuery
                .replaceAll("(?i)\\bkm\\.?\\s*\\d+(?:\\.\\d+)?\\b", "")
                .replaceAll("\\b\\d{1,6}\\b", "")
                .replaceAll("\\s+", " ")
                .trim();
        if (withoutNumbers.length() >= 4 && !withoutNumbers.equals(normalizedQuery)) {
            String fallbackUrl = String.format(
                    Locale.US,
                    "https://photon.komoot.io/api/?q=%s&limit=5&lat=%.6f&lon=%.6f&bbox=%s&lang=es",
                    URLEncoder.encode(withoutNumbers, StandardCharsets.UTF_8), biasLat, biasLon, PERU_BBOX
            );
            return fetchPhoton(fallbackUrl);
        }

        return List.of();
    }

    @Override
    public Optional<GeocodingResult> reverse(double latitude, double longitude) {
        String url = String.format(
                Locale.US,
                "https://nominatim.openstreetmap.org/reverse?format=json&lat=%.6f&lon=%.6f&zoom=18&addressdetails=1&accept-language=es",
                latitude, longitude
        );

        Optional<GeocodingResult> nominatimResult = reverseFromNominatim(url);
        if (nominatimResult.isPresent()) {
            return nominatimResult;
        }

        // Fallback a Photon reverse si Nominatim falla, hace timeout o no devuelve resultado
        String photonReverseUrl = String.format(
                Locale.US,
                "https://photon.komoot.io/reverse?lat=%.6f&lon=%.6f&lang=es",
                latitude, longitude
        );
        List<GeocodingResult> photonResults = fetchPhoton(photonReverseUrl);
        return photonResults.isEmpty() ? Optional.empty() : Optional.of(photonResults.get(0));
    }

    private Optional<GeocodingResult> reverseFromNominatim(String url) {
        try {
            String body = executeNominatimGet(url);
            if (body == null || body.isBlank()) {
                return Optional.empty();
            }
            JsonNode root = objectMapper.readTree(body);
            if (!root.hasNonNull("display_name") || !root.hasNonNull("lat") || !root.hasNonNull("lon")) {
                return Optional.empty();
            }

            JsonNode addr = root.path("address");
            String street = firstNonBlank(
                    addr.path("road").asText(null),
                    addr.path("pedestrian").asText(null),
                    addr.path("footway").asText(null),
                    addr.path("path").asText(null),
                    addr.path("amenity").asText(null),
                    addr.path("building").asText(null)
            );
            String houseNumber = addr.path("house_number").asText("").trim();
            String streetWithNumber = street != null
                    ? (houseNumber.isEmpty() ? street : street + " " + houseNumber)
                    : null;
            String zone = firstNonBlank(
                    addr.path("neighbourhood").asText(null),
                    addr.path("quarter").asText(null),
                    addr.path("residential").asText(null)
            );
            String district = firstNonBlank(
                    addr.path("suburb").asText(null),
                    addr.path("city_district").asText(null),
                    addr.path("district").asText(null),
                    addr.path("town").asText(null),
                    addr.path("village").asText(null)
            );
            String city = firstNonBlank(
                    addr.path("city").asText(null),
                    addr.path("county").asText(null),
                    addr.path("province").asText(null),
                    addr.path("state").asText(null)
            );
            String province = firstNonBlank(
                    addr.path("province").asText(null),
                    addr.path("county").asText(null),
                    addr.path("city").asText(null)
            );
            String state = addr.path("state").asText(null);
            String country = addr.path("country").asText("Perú");

            String displayName = (streetWithNumber != null || zone != null || district != null)
                    ? cleanAddressSegments(List.of(
                    nullToEmpty(streetWithNumber),
                    nullToEmpty(zone),
                    nullToEmpty(district),
                    nullToEmpty(city),
                    country
            ))
                    : cleanDisplayName(root.path("display_name").asText(""));

            return Optional.of(new GeocodingResult(
                    displayName,
                    Double.parseDouble(root.path("lat").asText()),
                    Double.parseDouble(root.path("lon").asText()),
                    street,
                    houseNumber.isEmpty() ? null : houseNumber,
                    district != null ? district : zone,
                    city,
                    province,
                    state
            ));
        } catch (Exception ex) {
            log.warn("Error en reverse geocoding Nominatim (se intentará fallback Photon): {}", ex.getMessage());
            return Optional.empty();
        }
    }

    private List<GeocodingResult> fetchPhoton(String url) {
        try {
            String body = executeGet(url);
            if (body == null || body.isBlank()) {
                return List.of();
            }
            JsonNode root = objectMapper.readTree(body);
            JsonNode features = root.path("features");
            if (!features.isArray()) {
                return List.of();
            }

            List<GeocodingResult> results = new ArrayList<>();
            for (JsonNode f : features) {
                JsonNode props = f.path("properties");
                String countryCode = props.path("countrycode").asText("");
                if (!countryCode.isEmpty() && !"PE".equalsIgnoreCase(countryCode)) {
                    continue;
                }
                JsonNode coords = f.path("geometry").path("coordinates");
                if (!coords.isArray() || coords.size() < 2) {
                    continue;
                }
                double lon = coords.get(0).asDouble();
                double lat = coords.get(1).asDouble();

                String street = firstNonBlank(props.path("street").asText(null), props.path("name").asText(null));
                String houseNumber = props.path("housenumber").asText("").trim();
                String district = firstNonBlank(props.path("district").asText(null), props.path("suburb").asText(null));
                String city = firstNonBlank(props.path("city").asText(null), props.path("county").asText(null), props.path("state").asText(null));
                String state = props.path("state").asText(null);
                String fullStreet = street != null ? (houseNumber.isEmpty() ? street : street + " " + houseNumber) : "";

                String displayName = cleanAddressSegments(List.of(
                        fullStreet,
                        nullToEmpty(district),
                        nullToEmpty(city),
                        props.path("country").asText("Perú")
                ));
                if (displayName.isEmpty()) {
                    displayName = props.path("name").asText("Ubicación en Perú");
                }

                results.add(new GeocodingResult(
                        displayName,
                        lat,
                        lon,
                        street,
                        houseNumber.isEmpty() ? null : houseNumber,
                        district,
                        city,
                        props.path("county").asText(city),
                        state
                ));
            }
            return results;
        } catch (Exception ex) {
            log.warn("Error consultando Photon geocoding: {}", ex.getMessage());
            return List.of();
        }
    }

    private List<GeocodingResult> fetchNominatimSearch(String url) {
        try {
            String body = executeNominatimGet(url);
            if (body == null || body.isBlank()) {
                return List.of();
            }
            JsonNode items = objectMapper.readTree(body);
            if (!items.isArray()) {
                return List.of();
            }
            List<GeocodingResult> results = new ArrayList<>();
            for (JsonNode item : items) {
                if (!item.hasNonNull("lat") || !item.hasNonNull("lon")) {
                    continue;
                }
                JsonNode addr = item.path("address");
                String street = addr.path("road").asText(null);
                String houseNumber = addr.path("house_number").asText(null);
                String district = firstNonBlank(addr.path("suburb").asText(null), addr.path("neighbourhood").asText(null), addr.path("district").asText(null));
                String city = firstNonBlank(addr.path("city").asText(null), addr.path("town").asText(null), addr.path("village").asText(null));
                String province = firstNonBlank(addr.path("province").asText(null), addr.path("county").asText(null));
                String state = addr.path("state").asText(null);

                results.add(new GeocodingResult(
                        cleanDisplayName(item.path("display_name").asText("")),
                        Double.parseDouble(item.path("lat").asText()),
                        Double.parseDouble(item.path("lon").asText()),
                        street,
                        houseNumber,
                        district,
                        city,
                        province,
                        state
                ));
            }
            return results;
        } catch (Exception ex) {
            log.warn("Error consultando Nominatim search: {}", ex.getMessage());
            return List.of();
        }
    }

    protected String executeNominatimGet(String url) throws Exception {
        synchronized (nominatimLock) {
            long now = System.currentTimeMillis();
            long waitMs = NOMINATIM_MIN_INTERVAL_MS - (now - lastNominatimCallMs);
            if (waitMs > 0) {
                Thread.sleep(waitMs);
            }
            lastNominatimCallMs = System.currentTimeMillis();
        }
        return executeGet(url);
    }

    protected String executeGet(String url) throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(REQUEST_TIMEOUT)
                .header("User-Agent", USER_AGENT)
                .header("Accept", "application/json")
                .GET()
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() >= 200 && response.statusCode() < 300) {
            return response.body();
        }
        log.warn("Respuesta HTTP {} desde geocoding externo", response.statusCode());
        return null;
    }

    public static String cleanDisplayName(String rawDisplayName) {
        if (rawDisplayName == null || rawDisplayName.isBlank()) {
            return "";
        }
        return cleanAddressSegments(List.of(rawDisplayName.split(",")));
    }

    public static String cleanAddressSegments(List<String> segments) {
        Set<String> seenNormalized = new LinkedHashSet<>();
        List<String> result = new ArrayList<>();

        for (String raw : segments) {
            if (raw == null) continue;
            String seg = raw.trim();
            if (seg.isEmpty() || POSTAL_CODE_PATTERN.matcher(seg).matches()) {
                continue;
            }
            String normalized = Normalizer.normalize(seg.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                    .replaceAll("[\\p{InCombiningDiacriticalMarks}]", "")
                    .replaceAll("\\b(provincia|departamento|region|municipalidad|metropolitana|gobierno regional)\\b", "")
                    .replaceAll("\\s+", " ")
                    .trim();
            if (normalized.isEmpty()) continue;

            boolean duplicate = false;
            for (String seen : seenNormalized) {
                if (seen.equals(normalized) || (seen.length() > 2 && normalized.length() > 2
                        && (seen.contains(normalized) || normalized.contains(seen)))) {
                    duplicate = true;
                    break;
                }
            }
            if (!duplicate) {
                seenNormalized.add(normalized);
                result.add(seg);
            }
        }
        return String.join(", ", result);
    }

    private static String firstNonBlank(String... candidates) {
        for (String c : candidates) {
            if (c != null && !c.isBlank()) {
                return c.trim();
            }
        }
        return null;
    }

    private static String nullToEmpty(String s) {
        return s != null ? s : "";
    }
}
