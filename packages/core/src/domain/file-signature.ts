const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const JPEG_MAGIC = [0xff, 0xd8, 0xff] as const;
const GIF_MAGIC = [0x47, 0x49, 0x46, 0x38] as const;
const BMP_MAGIC = [0x42, 0x4d] as const;
const RIFF_MAGIC = [0x52, 0x49, 0x46, 0x46] as const;
const WEBP_MAGIC = [0x57, 0x45, 0x42, 0x50] as const;
const AVI_MAGIC = [0x41, 0x56, 0x49, 0x20] as const;
const WAVE_MAGIC = [0x57, 0x41, 0x56, 0x45] as const;
const MP4_FTYP = [0x66, 0x74, 0x79, 0x70] as const;
const MOV_ATOMS = [
  MP4_FTYP,
  [0x6d, 0x6f, 0x6f, 0x76],
  [0x6d, 0x64, 0x61, 0x74],
  [0x77, 0x69, 0x64, 0x65],
  [0x66, 0x72, 0x65, 0x65],
  [0x70, 0x6e, 0x6f, 0x74],
] as const;
const WEBM_MAGIC = [0x1a, 0x45, 0xdf, 0xa3] as const;
const OGG_MAGIC = [0x4f, 0x67, 0x67, 0x53] as const;
const ID3_MAGIC = [0x49, 0x44, 0x33] as const;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const;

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

function hasNullByte(data: Uint8Array): boolean {
  return data.includes(0x00);
}

function hasUnsafeSvgMarkup(content: string): boolean {
  const lower = content.toLowerCase();
  if (lower.includes('<script') || lower.includes('javascript:')) {
    return true;
  }
  return /<\s*iframe/i.test(lower) || /\bon[a-z]+\s*=/i.test(lower);
}

function isSvgSignatureValid(data: Uint8Array): boolean {
  if (hasNullByte(data)) {
    return false;
  }
  const content = utf8Decoder.decode(data);
  if (!/<svg[\s>]/i.test(content)) {
    return false;
  }
  return !hasUnsafeSvgMarkup(content);
}

function isImageSignatureValid(data: Uint8Array, mime: string): boolean | null {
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
  if (mime === 'image/bmp') {
    return matchesBytes(data, BMP_MAGIC);
  }
  if (mime === 'image/avif') {
    return matchesBytes(data, MP4_FTYP, 4);
  }
  if (mime === 'image/svg+xml') {
    return isSvgSignatureValid(data);
  }
  return null;
}

function isVideoSignatureValid(data: Uint8Array, mime: string): boolean | null {
  if (mime === 'video/mp4' || mime === 'video/x-m4v') {
    return matchesBytes(data, MP4_FTYP, 4);
  }
  if (mime === 'video/quicktime') {
    return MOV_ATOMS.some((atom) => matchesBytes(data, atom, 4));
  }
  if (mime === 'video/webm' || mime === 'video/x-matroska') {
    return matchesBytes(data, WEBM_MAGIC);
  }
  if (mime === 'video/ogg') {
    return matchesBytes(data, OGG_MAGIC);
  }
  if (mime === 'video/x-msvideo') {
    return matchesBytes(data, RIFF_MAGIC, 0) && matchesBytes(data, AVI_MAGIC, 8);
  }
  return null;
}

function isAudioSignatureValid(data: Uint8Array, mime: string): boolean | null {
  if (mime === 'audio/mpeg') {
    return (
      matchesBytes(data, ID3_MAGIC) ||
      (data.length >= 2 && data[0] === 0xff && (data[1]! & 0xe0) === 0xe0)
    );
  }
  if (mime === 'audio/wav') {
    return matchesBytes(data, RIFF_MAGIC, 0) && matchesBytes(data, WAVE_MAGIC, 8);
  }
  if (mime === 'audio/mp4') {
    return matchesBytes(data, MP4_FTYP, 4);
  }
  if (mime === 'audio/ogg' || mime === 'application/ogg') {
    return matchesBytes(data, OGG_MAGIC);
  }
  if (mime === 'audio/webm') {
    return matchesBytes(data, WEBM_MAGIC);
  }
  return null;
}

function isDocumentSignatureValid(
  data: Uint8Array,
  mime: string,
): boolean | null {
  if (mime === 'application/pdf') {
    return matchesBytes(data, PDF_MAGIC);
  }
  if (mime === 'text/html') {
    return !hasNullByte(data);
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

  const mime = mimeType.toLowerCase().split(';')[0]?.trim() ?? '';
  const check =
    isImageSignatureValid(data, mime) ??
    isVideoSignatureValid(data, mime) ??
    isAudioSignatureValid(data, mime) ??
    isDocumentSignatureValid(data, mime);
  if (check !== null) {
    return check;
  }

  if (hasNullByte(data)) {
    return false;
  }
  const content = utf8Decoder.decode(data);
  return !hasUnsafeMarkup(content);
}
