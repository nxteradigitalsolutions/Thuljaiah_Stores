/**
 * Shared server-side image resizing & compression via Sharp.
 * Keeps product photos and scanned customer shopping lists fast and compact.
 */

export function extensionFromMime(mime: string): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export async function optimizeUploadedImage(
  fileBytes: Uint8Array,
  mimeType: string,
  options?: { maxDimension?: number; jpegQuality?: number },
): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const maxDimension = options?.maxDimension ?? 1200;
  const quality = options?.jpegQuality ?? 82;

  try {
    const { default: sharp } = await import('sharp');
    const base = sharp(Buffer.from(fileBytes)).rotate().resize({
      width: maxDimension,
      height: maxDimension,
      fit: 'inside',
      withoutEnlargement: true,
    });

    let targetMime = mimeType;
    let outputBuffer: Buffer;

    if (mimeType === 'image/webp') {
      outputBuffer = await base.webp({ quality }).toBuffer();
    } else if (mimeType === 'image/png') {
      if (fileBytes.byteLength > 150 * 1024) {
        targetMime = 'image/webp';
        outputBuffer = await base.webp({ quality }).toBuffer();
      } else {
        outputBuffer = await base
          .png({ compressionLevel: 9, palette: true })
          .toBuffer();
      }
    } else {
      targetMime = 'image/jpeg';
      outputBuffer = await base.jpeg({ quality, mozjpeg: true }).toBuffer();
    }

    if (outputBuffer.byteLength > 0 && outputBuffer.byteLength < fileBytes.byteLength) {
      return { bytes: new Uint8Array(outputBuffer), mimeType: targetMime };
    }
  } catch {
    // Fall back gracefully if bytes cannot be decoded (e.g. unit-test buffers).
  }

  return { bytes: fileBytes, mimeType };
}
