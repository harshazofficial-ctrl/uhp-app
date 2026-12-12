// Image helpers (expo-image-manipulator):
//  * shrinkForUpload — keeps document photos sharp but under the AI's
//    5 MB image limit (longest side 2000 px, JPEG).
//  * makePreview     — a tiny preview (384 px) used only for the gallery scan.

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export async function shrinkForUpload(uri: string, width?: number, height?: number): Promise<{ uri: string }> {
  const ctx = ImageManipulator.manipulate(uri);
  const longest = Math.max(width ?? 0, height ?? 0);
  if (!longest || longest > 2000) {
    if ((width ?? 0) >= (height ?? 0)) ctx.resize({ width: 2000 });
    else ctx.resize({ height: 2000 });
  }
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return { uri: saved.uri };
}

export async function makePreview(uri: string): Promise<string | null> {
  try {
    const ctx = ImageManipulator.manipulate(uri);
    ctx.resize({ width: 384 });
    const image = await ctx.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.5, base64: true });
    return saved.base64 ?? null;
  } catch {
    return null;
  }
}
