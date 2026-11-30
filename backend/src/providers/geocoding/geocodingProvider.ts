export type GeocodeProviderName = 'OSM' | 'VIACEP_OSM' | 'GOOGLE' | 'MOCK';

export interface GeocodeResult {
  formattedAddress: string;
  lat: number;
  lng: number;
  provider: GeocodeProviderName;
  fromCache?: boolean;
}

export interface GeocodingProvider {
  geocode(addressText: string): Promise<GeocodeResult | null>;
}
