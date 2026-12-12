// Bulk import + bulk AI reading.
// Every file is uploaded to the user's private storage exactly like a
// single upload. AI reading then creates DRAFTS that the user reviews in
// the review queue — nothing is confirmed automatically.

import { shrinkForUpload } from '../../lib/images';
import { createDocument } from '../records/api';
import { PickedFile } from '../records/types';
import { runScan } from '../scanner/api';
import { GalleryMatch, localUriFor, toRecordCategory } from './gallery';

export type ImportSummary = { imported: string[]; skipped: number; failed: number };

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export async function importGalleryMatches(
  userId: string,
  matches: GalleryMatch[],
  onProgress: (done: number, total: number) => void,
): Promise<ImportSummary> {
  const summary: ImportSummary = { imported: [], skipped: 0, failed: 0 };
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    try {
      const local = await localUriFor(m.assetId);
      if (!local) {
        summary.failed += 1;
        continue;
      }
      const small = await shrinkForUpload(local, m.width, m.height);
      const result = await createDocument(
        userId,
        { uri: small.uri, name: `${m.label}.jpg`, mimeType: 'image/jpeg', size: null },
        {
          category: toRecordCategory(m.category),
          title: m.label,
          doc_date: isoDay(m.createdAt),
          provider_name: null,
          doctor_name: null,
          department: null,
          notes: null,
        },
        { source: 'gallery', sourceRef: `gallery:${m.assetId}` },
      );
      if (result.error === 'already_imported') summary.skipped += 1;
      else if (result.error !== null) summary.failed += 1;
      else summary.imported.push(result.data.id);
    } catch {
      summary.failed += 1;
    }
    onProgress(i + 1, matches.length);
  }
  return summary;
}

export async function importFiles(
  userId: string,
  files: PickedFile[],
  onProgress: (done: number, total: number) => void,
): Promise<ImportSummary> {
  const summary: ImportSummary = { imported: [], skipped: 0, failed: 0 };
  const today = isoDay(Date.now());
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const title = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 80) || 'Imported document';
    const result = await createDocument(
      userId,
      f,
      { category: 'other', title, doc_date: today, provider_name: null, doctor_name: null, department: null, notes: null },
      { source: 'files' },
    );
    if (result.error !== null) summary.failed += 1;
    else summary.imported.push(result.data.id);
    onProgress(i + 1, files.length);
  }
  return summary;
}

export type ReadSummary = { drafted: number; failed: number; stoppedReason: string | null };

// Reads documents one by one. Stops early on a daily limit or missing consent.
export async function readAllWithAI(
  documentIds: string[],
  onProgress: (done: number, total: number) => void,
  isCancelled: () => boolean,
): Promise<ReadSummary> {
  const summary: ReadSummary = { drafted: 0, failed: 0, stoppedReason: null };
  for (let i = 0; i < documentIds.length; i++) {
    if (isCancelled()) {
      summary.stoppedReason = 'Stopped by you.';
      break;
    }
    const result = await runScan(documentIds[i]);
    if (result.error === null) summary.drafted += 1;
    else {
      summary.failed += 1;
      if (/limit|switched off|credit|not set up/i.test(result.error)) {
        summary.stoppedReason = result.error;
        break;
      }
    }
    onProgress(i + 1, documentIds.length);
  }
  return summary;
}
