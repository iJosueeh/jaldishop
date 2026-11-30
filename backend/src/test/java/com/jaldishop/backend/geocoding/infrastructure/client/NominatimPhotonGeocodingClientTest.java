package com.jaldishop.backend.geocoding.infrastructure.client;

import com.jaldishop.backend.geocoding.domain.model.GeocodingResult;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

class NominatimPhotonGeocodingClientTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void reverseFallsBackToPhotonWhenNominatimFails() {
        NominatimPhotonGeocodingClient client = new NominatimPhotonGeocodingClient(objectMapper) {
            @Override
            protected String executeNominatimGet(String url) throws Exception {
                throw new RuntimeException("Nominatim timeout");
            }

            @Override
            protected String executeGet(String url) {
                return """
                        {
                          "features": [
                            {
                              "geometry": { "coordinates": [-76.94312, -12.16421] },
                              "properties": {
                                "countrycode": "PE",
                                "street": "Calle Coronel Alfonso Ugarte",
                                "housenumber": "521",
                                "district": "Villa María del Triunfo",
                                "city": "Lima",
                                "country": "Perú"
                              }
                            }
                          ]
                        }
                        """;
            }
        };

        Optional<GeocodingResult> result = client.reverse(-12.16421, -76.94312);

        assertThat(result).isPresent();
        assertThat(result.get().road()).isEqualTo("Calle Coronel Alfonso Ugarte");
        assertThat(result.get().houseNumber()).isEqualTo("521");
        assertThat(result.get().suburb()).isEqualTo("Villa María del Triunfo");
        assertThat(result.get().displayName()).contains("Calle Coronel Alfonso Ugarte 521");
    }

    @Test
    void reverseUsesNominatimWhenAvailable() {
        NominatimPhotonGeocodingClient client = new NominatimPhotonGeocodingClient(objectMapper) {
            @Override
            protected String executeNominatimGet(String url) {
                return """
                        {
                          "lat": "-12.164210",
                          "lon": "-76.943120",
                          "display_name": "Calle Coronel Alfonso Ugarte, Villa María del Triunfo, Lima, Perú",
                          "address": {
                            "road": "Calle Coronel Alfonso Ugarte",
                            "house_number": "521",
                            "suburb": "Villa María del Triunfo",
                            "city": "Lima",
                            "country": "Perú"
                          }
                        }
                        """;
            }

            @Override
            protected String executeGet(String url) {
                throw new AssertionError("No debía llamar a Photon cuando Nominatim respondió");
            }
        };

        Optional<GeocodingResult> result = client.reverse(-12.16421, -76.94312);

        assertThat(result).isPresent();
        assertThat(result.get().road()).isEqualTo("Calle Coronel Alfonso Ugarte");
        assertThat(result.get().houseNumber()).isEqualTo("521");
    }
}
