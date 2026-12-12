// Nearby care — gets the phone's location (only when the user asks) and
// searches through the places-search function. Results are not stored.

import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';

export type Category = 'hospital' | 'specialist' | 'pharmacy' | 'lab';

export type Place = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  type: string | null;
  phone: string | null;
  phone_intl: string | null;
  open_now: boolean | null;
  temporarily_closed: boolean;
  rating: number | null;
  rating_count: number | null;
  maps_url: string | null;
};

export type SearchResult = { results: Place[]; map: string | null; labels: string; center: { lat: number; lng: number } };

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'hospital', label: 'Hospitals' },
  { value: 'specialist', label: 'Specialists' },
  { value: 'pharmacy', label: 'Pharmacies' },
  { value: 'lab', label: 'Labs' },
];

export const SPECIALTIES = [
  'General physician',
  'Cardiologist',
  'Gynaecologist',
  'Paediatrician',
  'Dermatologist',
  'Orthopaedic',
  'ENT specialist',
  'Eye specialist',
  'Dentist',
  'Neurologist',
  'Diabetologist',
  'Endocrinologist',
  'Gastroenterologist',
  'Pulmonologist',
  'Urologist',
  'Nephrologist',
  'Psychiatrist',
  'Oncologist',
  'Physiotherapist',
].map((s) => ({ value: s, label: s }));

export type Coords = { lat: number; lng: number };

export async function getLocation(): Promise<{ coords: Coords | null; error: string | null }> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') {
    return {
      coords: null,
      error: perm.canAskAgain
        ? 'UHP needs your location to find care near you.'
        : 'Location is turned off for this app. You can turn it on in iPhone Settings.',
    };
  }
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 });
    const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { coords: { lat: pos.coords.latitude, lng: pos.coords.longitude }, error: null };
  } catch {
    return { coords: null, error: 'Your location could not be found. Check that Location Services are on and try again.' };
  }
}

export async function searchNearby(params: {
  category: Category;
  specialty?: string | null;
  text?: string;
  coords: Coords;
  openNow?: boolean;
}): Promise<{ data: SearchResult | null; error: string | null }> {
  const { data, error } = await supabase.functions.invoke('places-search', {
    body: {
      category: params.category,
      specialty: params.specialty ?? '',
      text: params.text ?? '',
      lat: params.coords.lat,
      lng: params.coords.lng,
      open_now: !!params.openNow,
    },
  });
  if (error) {
    let message = 'The search did not work. Please try again.';
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        const b = await ctx.json();
        if (b?.message) message = b.message;
      }
    } catch {
      // keep default
    }
    return { data: null, error: message };
  }
  return { data: data as SearchResult, error: null };
}

// Straight-line distance in km (haversine).
export function distanceKm(a: Coords, b: Coords): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000 / 10) * 10} m` : `${km.toLocaleString(undefined, { maximumFractionDigits: 1 })} km`;
}
