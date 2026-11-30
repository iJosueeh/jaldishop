import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AddressMapPicker } from './AddressMapPicker';
import { geocodingService } from '@/shared/services/geocodingService';

const mockGetCurrentPosition = vi.fn();
const mockCancelLocation = vi.fn();

vi.mock('@/shared/hooks/useGeolocation', () => ({
  useGeolocation: () => ({
    isLocating: false,
    error: null,
    getCurrentPosition: mockGetCurrentPosition,
    cancelLocation: mockCancelLocation,
    clearError: vi.fn(),
  }),
}));

vi.mock('leaflet', () => {
  const marker = {
    on: vi.fn(),
    setLatLng: vi.fn(),
    getLatLng: vi.fn(() => ({ lat: -12.16421, lng: -76.94312 })),
    addTo: vi.fn().mockReturnThis(),
  };
  const map = {
    on: vi.fn(),
    remove: vi.fn(),
    removeLayer: vi.fn(),
    invalidateSize: vi.fn(),
    flyTo: vi.fn(),
    setView: vi.fn(),
    getCenter: vi.fn(() => ({ lat: -12.046374, lng: -77.042793 })),
  };
  const circle = { addTo: vi.fn().mockReturnThis() };
  const leafletMock = {
    map: vi.fn(() => map),
    tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
    control: { zoom: vi.fn(() => ({ addTo: vi.fn() })) },
    divIcon: vi.fn(() => ({})),
    marker: vi.fn(() => marker),
    circle: vi.fn(() => circle),
  };
  return {
    ...leafletMock,
    default: leafletMock,
  };
});

describe('AddressMapPicker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('no sobrescribe el buscador ni llama reverse cuando GPS tiene accuracy > 500 m y muestra botón de recuperación', async () => {
    const reverseSpy = vi.spyOn(geocodingService, 'reverse');
    mockGetCurrentPosition.mockResolvedValue({
      latitude: -12.1701,
      longitude: -76.9351,
      accuracyMeters: 820,
    });

    const onLocationChange = vi.fn();
    render(
      <AddressMapPicker
        latitude={null}
        longitude={null}
        accuracyMeters={820}
        initialSearchHint="C. Coronel Alfonso Ugarte 521, Villa María del Triunfo"
        onLocationChange={onLocationChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Usar mi ubicación actual/i }));

    await waitFor(() => {
      expect(onLocationChange).toHaveBeenCalledWith(
        expect.objectContaining({
          latitude: -12.1701,
          longitude: -76.9351,
          accuracyMeters: 820,
          source: 'GPS',
        })
      );
    });

    expect(reverseSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/Ubicación aproximada \(±820 m/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ubicar según mi dirección/i })).toBeTruthy();
  });
});
