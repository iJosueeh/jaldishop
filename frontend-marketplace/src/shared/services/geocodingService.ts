export interface GeocodingResult {
  displayName: string;
  latitude: number;
  longitude: number;
  road?: string | null;
  houseNumber?: string | null;
  suburb?: string | null;
  city?: string | null;
  province?: string | null;
  state?: string | null;
}

export const geocodingService = {
  async search(
    query: string,
    biasLat = -12.046374,
    biasLon = -77.042793,
    signal?: AbortSignal
  ): Promise<GeocodingResult[]> {
    const trimmed = query.trim();
    if (trimmed.length < 3) return [];

    const params = new URLSearchParams({
      q: trimmed,
      lat: String(biasLat),
      lon: String(biasLon),
    });

    const res = await fetch(`/api/geocoding/search?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  },

  async reverse(
    latitude: number,
    longitude: number,
    signal?: AbortSignal
  ): Promise<GeocodingResult | null> {
    const params = new URLSearchParams({
      lat: String(latitude),
      lon: String(longitude),
    });

    const res = await fetch(`/api/geocoding/reverse?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (res.status === 204 || !res.ok) return null;
    return (await res.json()) as GeocodingResult;
  },
};
