// Gallery scan engine.
// 1. Reads the photo library (expo-media-library) within the chosen scope.
// 2. Makes a tiny preview of each photo ON THE PHONE.
// 3. Sends previews in batches of 20 to the classify-previews server function.
// 4. Reports matches back as it goes. Can be cancelled at any time.
// Full-size photos never leave the phone during the scan.

import * as MediaLibrary from 'expo-media-library/legacy';
import { makePreview } from '../../lib/images';
import { supabase } from '../../lib/supabase';

export type ScanScope = {
  sinceMonths: number | null; // null = all time
  kinds: 'screenshots' | 'photos' | 'both';
  maxPhotos: number;
};

export type MedicalCategory =
  | 'prescription' | 'lab_report' | 'imaging' | 'consultation' | 'medical_bill' | 'insurance' | 'other_medical';

export type GalleryMatch = {
  assetId: string;
  uri: string; // for showing the thumbnail on the phone
  width: number;
  height: number;
  createdAt: number;
  category: MedicalCategory;
  label: string;
  confidence: 'high' | 'medium' | 'low';
};

export type ScanProgress = { checked: number; total: number; found: number };

export type PermissionResult = 'all' | 'limited' | 'denied';

export async function askPhotoPermission(): Promise<PermissionResult> {
  const p = await MediaLibrary.requestPermissionsAsync(false);
  if (!p.granted) return 'denied';
  return p.accessPrivileges === 'limited' ? 'limited' : 'all';
}

async function classify(items: { id: string; base64: string }[]) {
  const { data, error } = await supabase.functions.invoke('classify-previews', { body: { items } });
  if (error) {
    let message = 'The photos could not be checked. Please try again.';
    try {
      const ctx = (error as { context?: Response }).context;
      const body = ctx && typeof ctx.json === 'function' ? await ctx.json() : null;
      if (typeof body?.message === 'string') message = body.message;
    } catch {
      // keep default
    }
    throw new Error(message);
  }
  return (data?.results ?? []) as { id: string; category: string; label: string; confidence: 'high' | 'medium' | 'low' }[];
}

export async function scanGallery(
  scope: ScanScope,
  skipIds: Set<string>,
  onProgress: (p: ScanProgress) => void,
  onMatches: (m: GalleryMatch[]) => void,
  isCancelled: () => boolean,
): Promise<void> {
  const createdAfter = scope.sinceMonths ? Date.now() - scope.sinceMonths * 30 * 86_400_000 : undefined;

  // Count first so progress is meaningful
  const first = await MediaLibrary.getAssetsAsync({
    mediaType: MediaLibrary.MediaType.photo,
    first: 1,
    createdAfter,
  });
  const total = Math.min(first.totalCount, scope.maxPhotos);
  let checked = 0;
  let found = 0;
  onProgress({ checked, total, found });

  let after: string | undefined;
  let batch: { asset: MediaLibrary.Asset; base64: string }[] = [];

  const flush = async () => {
    if (!batch.length) return;
    const current = batch;
    batch = [];
    const results = await classify(current.map((b) => ({ id: b.asset.id, base64: b.base64 })));
    const byId = new Map(current.map((b) => [b.asset.id, b.asset]));
    const matches: GalleryMatch[] = [];
    for (const r of results) {
      if (r.category === 'not_medical') continue;
      const a = byId.get(r.id);
      if (!a) continue;
      matches.push({
        assetId: a.id,
        uri: a.uri,
        width: a.width,
        height: a.height,
        createdAt: a.creationTime,
        category: r.category as MedicalCategory,
        label: r.label,
        confidence: r.confidence,
      });
    }
    found += matches.length;
    if (matches.length) onMatches(matches);
  };

  while (checked < total && !isCancelled()) {
    const page = await MediaLibrary.getAssetsAsync({
      mediaType: MediaLibrary.MediaType.photo,
      sortBy: [[MediaLibrary.SortBy.creationTime, false]],
      first: 60,
      after,
      createdAfter,
    });

    for (const asset of page.assets) {
      if (checked >= total || isCancelled()) break;
      checked += 1;

      const isScreenshot = (asset.mediaSubtypes ?? []).includes('screenshot');
      if (scope.kinds === 'screenshots' && !isScreenshot) continue;
      if (scope.kinds === 'photos' && isScreenshot) continue;
      if (skipIds.has(asset.id)) continue;

      try {
        // Only photos already on the phone (does not download from iCloud)
        const info = await MediaLibrary.getAssetInfoAsync(asset, { shouldDownloadFromNetwork: false });
        if (!info.localUri) continue;
        const base64 = await makePreview(info.localUri);
        if (base64) batch.push({ asset, base64 });
      } catch {
        // skip unreadable photos
      }

      if (batch.length >= 20) {
        await flush();
        onProgress({ checked, total, found });
      }
    }

    onProgress({ checked, total, found });
    if (!page.hasNextPage) break;
    after = page.endCursor;
  }

  if (!isCancelled()) await flush();
  onProgress({ checked, total, found });
}

// Full-size copy of a gallery photo, ready to upload
export async function localUriFor(assetId: string): Promise<string | null> {
  const info = await MediaLibrary.getAssetInfoAsync(assetId, { shouldDownloadFromNetwork: true });
  return info.localUri ?? null;
}

export const CATEGORY_LABEL: Record<MedicalCategory, string> = {
  prescription: 'Prescription',
  lab_report: 'Lab report',
  imaging: 'Imaging',
  consultation: 'Consultation',
  medical_bill: 'Medical bill',
  insurance: 'Insurance',
  other_medical: 'Other medical',
};

// Map the scanner's categories onto record types
export function toRecordCategory(c: MedicalCategory): 'prescription' | 'lab_report' | 'imaging' | 'consultation' | 'other' {
  if (c === 'prescription' || c === 'lab_report' || c === 'imaging' || c === 'consultation') return c;
  return 'other';
}
