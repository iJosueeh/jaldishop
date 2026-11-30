package com.jaldishop.backend.geocoding.application.service;

import com.jaldishop.backend.geocoding.domain.model.GeocodingResult;
import com.jaldishop.backend.geocoding.domain.port.GeocodingProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GeocodingServiceTest {

    @Mock
    private GeocodingProvider provider;

    private GeocodingService service;

    @BeforeEach
    void setUp() {
        service = new GeocodingService(provider);
    }

    @Test
    void normalizesPeruvianAbbreviationsAndGluedNumbers() {
        assertThat(service.normalizeQuery("C.Coronel 521Villa"))
                .isEqualTo("Calle Coronel 521 Villa");
        assertThat(service.normalizeQuery("Av.Larco 1234, Miraflores"))
                .isEqualTo("Avenida Larco 1234, Miraflores");
        assertThat(service.normalizeQuery("Jr.Junin 100"))
                .isEqualTo("Jirón Junin 100");
        assertThat(service.normalizeQuery("C.Coronel Alfonso Ugarte 521\nVilla María del Triunfo 15818"))
                .isEqualTo("Calle Coronel Alfonso Ugarte 521 Villa María del Triunfo");
        assertThat(service.normalizeQuery("Panamericana Sur km 16, Villa EL Salvador 15842"))
                .isEqualTo("Panamericana Sur km 16, Villa EL Salvador");
    }

    @Test
    void cachesSearchResultsAndAvoidsDuplicateProviderCalls() {
        GeocodingResult result = new GeocodingResult(
                "Avenida José Larco 1234, Miraflores, Lima, Perú",
                -12.1211, -77.0297, "Avenida José Larco", "1234",
                "Miraflores", "Lima", "Lima", "Lima"
        );
        when(provider.search("Avenida Larco 1234", -12.046374, -77.042793))
                .thenReturn(List.of(result));

        List<GeocodingResult> first = service.search("Av. Larco 1234", -12.046374, -77.042793);
        List<GeocodingResult> second = service.search("Av. Larco 1234", -12.046374, -77.042793);

        assertThat(first).hasSize(1);
        assertThat(second).hasSize(1);
        verify(provider, times(1)).search("Avenida Larco 1234", -12.046374, -77.042793);
    }

    @Test
    void cachesReverseGeocodingByFourDecimalGrid() {
        GeocodingResult result = new GeocodingResult(
                "Plaza de Armas, Arequipa, Perú",
                -16.3989, -71.5350, "Portal de Flores", null,
                "Arequipa", "Arequipa", "Arequipa", "Arequipa"
        );
        when(provider.reverse(-16.39891, -71.53501)).thenReturn(Optional.of(result));

        Optional<GeocodingResult> first = service.reverse(-16.39891, -71.53501);
        Optional<GeocodingResult> second = service.reverse(-16.39892, -71.53502);

        assertThat(first).isPresent();
        assertThat(second).isPresent();
        verify(provider, times(1)).reverse(anyDouble(), anyDouble());
    }

    @Test
    void rejectsOutOfRangeCoordinates() {
        assertThatThrownBy(() -> service.reverse(95.0, -77.0))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.reverse(-12.0, 190.0))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
