// Picking a file: camera photo, photo library, or a PDF / image from Files.
// Returns null if the user cancels; throws a friendly Error on problems.

import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { shrinkForUpload } from '../../lib/images';
import { DocMime, PickedFile } from './types';

function normaliseMime(mime: string | null | undefined, name: string): DocMime | null {
  const m = (mime ?? '').toLowerCase();
  const n = name.toLowerCase();
  if (m === 'application/pdf' || n.endsWith('.pdf')) return 'application/pdf';
  if (m.includes('heic') || m.includes('heif') || n.endsWith('.heic')) return 'image/heic';
  if (m === 'image/png' || n.endsWith('.png')) return 'image/png';
  if (m.startsWith('image/') || n.endsWith('.jpg') || n.endsWith('.jpeg')) return 'image/jpeg';
  return null;
}

export async function takePhoto(): Promise<PickedFile | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Camera access is off. You can allow it in iPhone Settings → Expo Go (or UHP) → Camera.');
  }
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
  if (result.canceled || !result.assets?.length) return null;
  const a = result.assets[0];
  const small = await shrinkForUpload(a.uri, a.width, a.height);
  return { uri: small.uri, name: (a.fileName ?? 'photo').replace(/\.[^.]+$/, '') + '.jpg', mimeType: 'image/jpeg', size: null };
}

export async function choosePhoto(): Promise<PickedFile | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
  if (result.canceled || !result.assets?.length) return null;
  const a = result.assets[0];
  // Photos are converted to a JPEG under 2000 px: sharp enough to read,
  // small enough for the AI scanner (also turns HEIC into JPEG).
  const small = await shrinkForUpload(a.uri, a.width, a.height);
  return { uri: small.uri, name: (a.fileName ?? 'photo').replace(/\.[^.]+$/, '') + '.jpg', mimeType: 'image/jpeg', size: null };
}

export async function chooseFile(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/jpeg', 'image/png', 'image/heic'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.length) return null;
  const a = result.assets[0];
  const mime = normaliseMime(a.mimeType, a.name);
  if (!mime) throw new Error('Only PDFs and photos (JPG, PNG, HEIC) can be added.');
  return { uri: a.uri, name: a.name, mimeType: mime, size: a.size ?? null };
}

// Several files at once (e.g. everything in WhatsApp's saved-files folder).
// Images are shrunk; PDFs are kept as they are.
export async function chooseManyFiles(): Promise<PickedFile[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/jpeg', 'image/png', 'image/heic'],
    copyToCacheDirectory: true,
    multiple: true,
  });
  if (result.canceled || !result.assets?.length) return [];
  const files: PickedFile[] = [];
  for (const a of result.assets.slice(0, 50)) {
    const mime = normaliseMime(a.mimeType, a.name);
    if (!mime) continue;
    if (mime === 'application/pdf') {
      files.push({ uri: a.uri, name: a.name, mimeType: mime, size: a.size ?? null });
    } else {
      try {
        const small = await shrinkForUpload(a.uri);
        files.push({ uri: small.uri, name: a.name.replace(/\.[^.]+$/, '') + '.jpg', mimeType: 'image/jpeg', size: null });
      } catch {
        // skip images that cannot be read
      }
    }
  }
  return files;
}
