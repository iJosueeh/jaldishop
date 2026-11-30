'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Search,
  Crosshair,
  MapPin,
  Loader2,
  X,
  AlertTriangle,
} from 'lucide-react';
import { geocodingService, GeocodingResult } from '@/shared/services/geocodingService';
import { useGeolocation } from '@/shared/hooks/useGeolocation';
import { LocationSource } from '@/features/customer/types/customer.types';

export interface SelectedMapLocation {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  source: LocationSource;
  geocodingResult?: GeocodingResult | null;
}

interface AddressMapPickerProps {
  latitude: number | null;
  longitude: number | null;
  accuracyMeters?: number | null;
  initialSearchHint?: string;
  onLocationChange: (location: SelectedMapLocation) => void;
  compact?: boolean;
}

const DEFAULT_LIMA_LAT = -12.046374;
const DEFAULT_LIMA_LNG = -77.042793;
const COARSE_GPS_THRESHOLD_METERS = 150;
const SKIP_REVERSE_GPS_THRESHOLD_METERS = 500;

function resolveZoomForAccuracy(acc: number | null): number {
  if (acc == null) return 16;
  if (acc <= COARSE_GPS_THRESHOLD_METERS) return 17;
  if (acc <= SKIP_REVERSE_GPS_THRESHOLD_METERS) return 15;
  return 14;
}

export function AddressMapPicker({
  latitude,
  longitude,
  accuracyMeters = null,
  initialSearchHint,
  onLocationChange,
  compact = false,
}: AddressMapPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markerRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const accuracyCircleRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletRef = useRef<any>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const autoCenteredHintRef = useRef<string | null>(null);
  const onLocationChangeRef = useRef(onLocationChange);
  onLocationChangeRef.current = onLocationChange;

  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<GeocodingResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const {
    isLocating,
    error: geoError,
    getCurrentPosition,
    cancelLocation,
    clearError,
  } = useGeolocation();

  const updateAccuracyCircle = useCallback(
    (lat: number | null, lng: number | null, acc: number | null) => {
      if (!mapRef.current || !leafletRef.current) return;
      if (accuracyCircleRef.current) {
        mapRef.current.removeLayer(accuracyCircleRef.current);
        accuracyCircleRef.current = null;
      }
      if (lat != null && lng != null && acc != null && acc > 30) {
        accuracyCircleRef.current = leafletRef.current
          .circle([lat, lng], {
            radius: acc,
            color: '#0284c7',
            fillColor: '#0284c7',
            fillOpacity: 0.12,
            weight: 1.5,
          })
          .addTo(mapRef.current);
      }
    },
    []
  );

  const hasPinnedCoords =
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude);

  const triggerReverse = useCallback(
    async (lat: number, lng: number, source: LocationSource, acc: number | null) => {
      reverseAbortRef.current?.abort();
      const controller = new AbortController();
      reverseAbortRef.current = controller;

      onLocationChangeRef.current({
        latitude: lat,
        longitude: lng,
        accuracyMeters: acc,
        source,
        geocodingResult: undefined,
      });

      // Si el GPS es muy impreciso (> 500 m), evitar reverse geocoding para no consultar Nominatim ni sugerir otra calle
      if (source === 'GPS' && acc != null && acc > SKIP_REVERSE_GPS_THRESHOLD_METERS) {
        return;
      }

      try {
        const res = await geocodingService.reverse(lat, lng, controller.signal);
        if (!controller.signal.aborted && res) {
          const isCoarseGps = source === 'GPS' && acc != null && acc > COARSE_GPS_THRESHOLD_METERS;
          if (!isCoarseGps) {
            setSearchQuery(res.displayName);
          }
          onLocationChangeRef.current({
            latitude: lat,
            longitude: lng,
            accuracyMeters: acc,
            source,
            geocodingResult: res,
          });
        }
      } catch {
        // Ignorar abort o error silencioso de reverse geocoding
      }
    },
    []
  );

  // Inicializar Leaflet dinámicamente (zero SSR/initial-bundle impact)
  useEffect(() => {
    let mounted = true;
    let resizeObserver: ResizeObserver | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let mapInstance: any = null;

    const init = async () => {
      if (typeof window === 'undefined' || !containerRef.current) return;
      const L = await import('leaflet');
      if (!mounted || !containerRef.current) return;

      if ((containerRef.current as { _leaflet_id?: unknown })._leaflet_id) {
        return;
      }

      const startLat = hasPinnedCoords ? (latitude as number) : DEFAULT_LIMA_LAT;
      const startLng = hasPinnedCoords ? (longitude as number) : DEFAULT_LIMA_LNG;

      mapInstance = L.map(containerRef.current, {
        center: [startLat, startLng],
        zoom: hasPinnedCoords ? 16 : 12,
        zoomControl: false,
      });

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
        maxZoom: 19,
        crossOrigin: true,
      }).addTo(mapInstance);

      L.control.zoom({ position: 'bottomright' }).addTo(mapInstance);

      const pinIcon = L.divIcon({
        className: 'jaldishop-customer-pin',
        html: `
          <div style="width: 34px; height: 44px; cursor: grab; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.35));">
            <svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 36 48" fill="none">
              <path d="M18 2C9.163 2 2 9.163 2 18C2 28.5 18 46 18 46C18 46 34 28.5 34 18C34 9.163 26.837 2 18 2Z" fill="#005141" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round"/>
              <circle cx="18" cy="18" r="6" fill="#feae2c"/>
            </svg>
          </div>
        `,
        iconSize: [34, 44],
        iconAnchor: [17, 42],
      });

      const marker = L.marker([startLat, startLng], {
        icon: pinIcon,
        draggable: true,
        autoPan: true,
      }).addTo(mapInstance);

      marker.on('dragend', () => {
        cancelLocation();
        const pos = marker.getLatLng();
        const fixedLat = Number(pos.lat.toFixed(6));
        const fixedLng = Number(pos.lng.toFixed(6));
        setShowDropdown(false);
        updateAccuracyCircle(null, null, null);
        triggerReverse(fixedLat, fixedLng, 'MAP_PIN', null);
      });

      mapInstance.on('click', (e: { latlng: { lat: number; lng: number } }) => {
        cancelLocation();
        const fixedLat = Number(e.latlng.lat.toFixed(6));
        const fixedLng = Number(e.latlng.lng.toFixed(6));
        marker.setLatLng([fixedLat, fixedLng]);
        setShowDropdown(false);
        updateAccuracyCircle(null, null, null);
        triggerReverse(fixedLat, fixedLng, 'MAP_PIN', null);
      });

      leafletRef.current = L;
      mapRef.current = mapInstance;
      markerRef.current = marker;

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          mapInstance?.invalidateSize();
        });
        resizeObserver.observe(containerRef.current);
      }

      setTimeout(() => mapInstance?.invalidateSize(), 120);
      if (mounted) setMapReady(true);
    };

    init();

    return () => {
      mounted = false;
      reverseAbortRef.current?.abort();
      searchAbortRef.current?.abort();
      resizeObserver?.disconnect();
      if (mapInstance) {
        mapInstance.remove();
        mapInstance = null;
      }
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sincronizar marcador cuando cambian coordenadas desde fuera (GPS / edición)
  useEffect(() => {
    if (!mapReady || !mapRef.current || !markerRef.current) return;
    if (!hasPinnedCoords) return;

    const current = markerRef.current.getLatLng();
    const latDiff = Math.abs(current.lat - (latitude as number));
    const lngDiff = Math.abs(current.lng - (longitude as number));
    if (latDiff > 0.00001 || lngDiff > 0.00001) {
      markerRef.current.setLatLng([latitude, longitude]);
      mapRef.current.flyTo([latitude, longitude], 16, { duration: 0.6 });
    }
  }, [latitude, longitude, hasPinnedCoords, mapReady]);

  // Para direcciones legacy sin coordenadas: pre-centrar el mapa usando hint UBIGEO/calle
  useEffect(() => {
    if (!mapReady || hasPinnedCoords || !initialSearchHint || initialSearchHint.trim().length < 4) {
      return;
    }
    if (autoCenteredHintRef.current === initialSearchHint) return;
    autoCenteredHintRef.current = initialSearchHint;

    const controller = new AbortController();
    geocodingService
      .search(initialSearchHint, DEFAULT_LIMA_LAT, DEFAULT_LIMA_LNG, controller.signal)
      .then((found) => {
        if (!controller.signal.aborted && found.length > 0 && mapRef.current && markerRef.current) {
          const first = found[0];
          markerRef.current.setLatLng([first.latitude, first.longitude]);
          mapRef.current.setView([first.latitude, first.longitude], 15);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [mapReady, hasPinnedCoords, initialSearchHint]);

  // Debounce de búsqueda 450 ms
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3 || !showDropdown) {
      return;
    }

    const timer = setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setIsSearching(true);
      try {
        const center = mapRef.current?.getCenter?.() ?? {
          lat: DEFAULT_LIMA_LAT,
          lng: DEFAULT_LIMA_LNG,
        };
        const data = await geocodingService.search(
          trimmed,
          center.lat,
          center.lng,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setResults(data);
        }
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [searchQuery, showDropdown]);

  const handleUseCurrentLocation = async () => {
    clearError();
    try {
      const pos = await getCurrentPosition();
      setShowDropdown(false);
      if (mapRef.current && markerRef.current) {
        markerRef.current.setLatLng([pos.latitude, pos.longitude]);
        mapRef.current.flyTo(
          [pos.latitude, pos.longitude],
          resolveZoomForAccuracy(pos.accuracyMeters),
          { duration: 0.7 }
        );
        updateAccuracyCircle(pos.latitude, pos.longitude, pos.accuracyMeters);
      }
      await triggerReverse(pos.latitude, pos.longitude, 'GPS', pos.accuracyMeters);

      // Si el GPS es por IP (>1500 m) y ya hay dirección/distrito escrito, centrar usando esa búsqueda
      const hint = initialSearchHint?.trim();
      if (
        pos.accuracyMeters != null &&
        pos.accuracyMeters > 1500 &&
        hint &&
        hint.length >= 4
      ) {
        try {
          const found = await geocodingService.search(hint, pos.latitude, pos.longitude);
          if (found.length > 0 && mapRef.current && markerRef.current) {
            const first = found[0];
            const fixedLat = Number(first.latitude.toFixed(6));
            const fixedLng = Number(first.longitude.toFixed(6));
            markerRef.current.setLatLng([fixedLat, fixedLng]);
            mapRef.current.flyTo([fixedLat, fixedLng], 16, { duration: 0.6 });
            updateAccuracyCircle(null, null, null);
            onLocationChangeRef.current({
              latitude: fixedLat,
              longitude: fixedLng,
              accuracyMeters: null,
              source: 'GEOCODING_SEARCH',
              geocodingResult: first,
            });
          }
        } catch {
          // Mantener posición aproximada si falla la búsqueda por hint
        }
      }
    } catch {
      // Error expuesto por geoError
    }
  };

  const handleSelectResult = (item: GeocodingResult) => {
    cancelLocation();
    const fixedLat = Number(item.latitude.toFixed(6));
    const fixedLng = Number(item.longitude.toFixed(6));
    setSearchQuery(item.displayName);
    setShowDropdown(false);
    updateAccuracyCircle(null, null, null);

    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng([fixedLat, fixedLng]);
      mapRef.current.flyTo([fixedLat, fixedLng], 17, { duration: 0.6 });
    }

    onLocationChangeRef.current({
      latitude: fixedLat,
      longitude: fixedLng,
      accuracyMeters: null,
      source: 'GEOCODING_SEARCH',
      geocodingResult: item,
    });
  };

  const handleSearchTypedAddress = () => {
    const hint = initialSearchHint?.trim();
    if (!hint || hint.length < 3) return;
    setSearchQuery(hint);
    setShowDropdown(true);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span className="text-xs font-bold text-stone-800 block">
            Ubica tu dirección en el mapa
          </span>
          <span className="text-[11px] text-stone-500">
            Busca tu calle, usa tu GPS o arrastra el pin hasta tu puerta.
          </span>
        </div>

        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={isLocating}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-[#005141]/10 hover:bg-[#005141]/15 text-[#005141] text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer shrink-0"
        >
          {isLocating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Crosshair className="w-3.5 h-3.5" />
          )}
          <span>{isLocating ? 'Ubicando...' : 'Usar mi ubicación actual'}</span>
        </button>
      </div>

      {geoError && (
        <div
          role="alert"
          className="flex items-start gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px]"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{geoError}</span>
        </div>
      )}

      {/* Buscador con autocompletado Perú */}
      <div className="relative">
        <div className="flex items-center gap-2 bg-white border border-stone-200 focus-within:border-[#005141] focus-within:ring-2 focus-within:ring-[#005141]/10 rounded-xl px-3 py-2 transition-all">
          <Search className="w-4 h-4 text-stone-400 shrink-0" />
          <input
            type="text"
            role="combobox"
            aria-expanded={showDropdown && results.length > 0}
            aria-controls="marketplace-map-results"
            autoComplete="off"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowDropdown(e.target.value.trim().length >= 3);
            }}
            onFocus={() => {
              if (searchQuery.trim().length >= 3 && results.length > 0) {
                setShowDropdown(true);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setShowDropdown(false);
            }}
            placeholder="Buscar calle, avenida o referencia en Perú..."
            aria-label="Buscar dirección en el mapa"
            className="w-full bg-transparent text-xs text-stone-900 placeholder-stone-400 outline-none"
          />
          {isSearching ? (
            <Loader2 className="w-3.5 h-3.5 text-[#005141] animate-spin shrink-0" />
          ) : (
            searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setResults([]);
                  setShowDropdown(false);
                }}
                aria-label="Limpiar búsqueda"
                className="p-0.5 text-stone-400 hover:text-stone-600 rounded-full"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </div>

        {showDropdown && (results.length > 0 || !isSearching) && (
          <div
            id="marketplace-map-results"
            role="listbox"
            className="absolute left-0 right-0 mt-1 z-[600] max-h-48 overflow-y-auto rounded-xl bg-white border border-stone-200 shadow-xl divide-y divide-stone-100"
          >
            {results.length > 0 ? (
              results.map((item, idx) => (
                <button
                  key={`${item.latitude}-${item.longitude}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => handleSelectResult(item)}
                  className="w-full text-left px-3 py-2 hover:bg-stone-50 flex items-start gap-2 transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#005141] shrink-0 mt-0.5" />
                  <span className="text-xs text-stone-700 line-clamp-2">
                    {item.displayName}
                  </span>
                </button>
              ))
            ) : (
              <div className="px-3 py-2.5 text-xs text-stone-500 text-center">
                No encontramos coincidencias exactas. Puedes mover el pin en el mapa.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Contenedor Leaflet con altura fija (CLS = 0) */}
      <div
        className={`relative w-full ${
          compact ? 'h-44 sm:h-48' : 'h-52 sm:h-60'
        } rounded-xl overflow-hidden border border-stone-200 bg-stone-100 shadow-inner`}
      >
        <div ref={containerRef} className="w-full h-full z-0" />
      </div>

      {/* Indicador de estado sin exponer lat/lng crudos al usuario */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        {hasPinnedCoords ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Ubicación exacta fijada en el mapa
            {typeof accuracyMeters === 'number' && ` (±${accuracyMeters} m)`}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-stone-500">
            <span className="w-2 h-2 rounded-full bg-stone-300" />
            Pin pendiente de confirmar (se intentará ubicar según tu dirección)
          </span>
        )}

        {typeof accuracyMeters === 'number' && accuracyMeters > COARSE_GPS_THRESHOLD_METERS && (
          <div
            aria-live="polite"
            className="w-full flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-medium"
          >
            <span>
              Ubicación aproximada (±{accuracyMeters} m, por Wi-Fi/IP). Busca tu calle arriba o arrastra el pin.
            </span>
            {initialSearchHint && initialSearchHint.trim().length >= 3 && (
              <button
                type="button"
                onClick={handleSearchTypedAddress}
                className="underline font-bold text-amber-950 hover:text-[#005141] cursor-pointer shrink-0"
              >
                Ubicar según mi dirección
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
