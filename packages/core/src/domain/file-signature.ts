const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const JPEG_MAGIC = [0xff, 0xd8, 0xff] as const;
const GIF_MAGIC = [0x47, 0x49, 0x46, 0x38] as const;
const RIFF_MAGIC = [0x52, 0x49, 0x46, 0x46] as const;
const WEBP_MAGIC = [0x57, 0x45, 0x42, 0x50] as const;
const MP4_FTYP = [0x66, 0x74, 0x79, 0x70] as const;
const WEBM_MAGIC = [0x1a, 0x45, 0xdf, 0xa3] as const;
const OGG_MAGIC = [0x4f, 0x67, 0x67, 0x53] as const;

const utf8Decoder = new TextDecoder('utf-8', { fatal: false });

function matchesBytes(
  data: Uint8Array,
  expected: readonly number[],
  offset = 0,
): boolean {
  if (data.length < offset + expected.length) {
    return false;
  }
  for (let i = 0; i < expected.length; i++) {
    if (data[offset + i] !== expected[i]) {
      return false;
    }
  }
  return true;
}

function isBinarySignatureValid(
  data: Uint8Array,
  mime: string,
): boolean | null {
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return matchesBytes(data, JPEG_MAGIC);
  }
  if (mime === 'image/png') {
    return matchesBytes(data, PNG_MAGIC);
  }
  if (mime === 'image/webp') {
    return matchesBytes(data, RIFF_MAGIC, 0) && matchesBytes(data, WEBP_MAGIC, 8);
  }
  if (mime === 'image/gif') {
    return matchesBytes(data, GIF_MAGIC);
  }
  return isMediaSignatureValid(data, mime);
}

function isMediaSignatureValid(
  data: Uint8Array,
  mime: string,
): boolean | null {
  if (mime === 'video/mp4') {
    return matchesBytes(data, MP4_FTYP, 4);
  }
  if (mime === 'video/webm') {
    return matchesBytes(data, WEBM_MAGIC);
  }
  if (
    mime === 'video/ogg' ||
    mime === 'audio/ogg' ||
    mime === 'application/ogg'
  ) {
    return matchesBytes(data, OGG_MAGIC);
  }
  return null;
}

function hasUnsafeMarkup(content: string): boolean {
  const lower = content.toLowerCase();
  if (
    lower.includes('<script') ||
    lower.includes('javascript:') ||
    lower.includes('<html') ||
    lower.includes('<body') ||
    lower.includes('<svg') ||
    lower.includes('<?xml')
  ) {
    return true;
  }
  return (
    /<\s*iframe/i.test(lower) ||
    /onload\s*=/i.test(lower) ||
    /onerror\s*=/i.test(lower)
  );
}

export function verifyFileSignature(
  data: Uint8Array,
  mimeType: string,
): boolean {
  if (!data || data.length === 0) {
    return false;
  }

  const mime = mimeType.toLowerCase();
  const binaryCheck = isBinarySignatureValid(data, mime);
  if (binaryCheck !== null) {
    return binaryCheck;
  }

  const content = utf8Decoder.decode(data);
  return !hasUnsafeMarkup(content);
}
