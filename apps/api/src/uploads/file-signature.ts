export function verifyFileSignature(buffer: Buffer, mimeType: string): boolean {
  if (!buffer || buffer.length === 0) {
    return false;
  }

  const mime = mimeType.toLowerCase();

  // 1. Check known binary mime types by magic bytes
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    // JPEG starts with FF D8 FF
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (mime === 'image/png') {
    // PNG starts with 89 50 4E 47 0D 0A 1A 0A
    const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (buffer.length < pngMagic.length) return false;
    return pngMagic.every((val, idx) => buffer[idx] === val);
  }

  if (mime === 'image/webp') {
    // WEBP starts with RIFF (52 49 46 46) at 0, and WEBP (57 45 42 50) at 8
    if (buffer.length < 12) return false;
    const isRiff =
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46;
    const isWebp =
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50;
    return isRiff && isWebp;
  }

  if (mime === 'image/gif') {
    // GIF starts with GIF8 (47 49 46 38)
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x47 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x38
    );
  }

  if (mime === 'video/mp4') {
    // MP4 has ftyp (66 74 79 70) at bytes 4-7
    if (buffer.length < 8) return false;
    return (
      buffer[4] === 0x66 &&
      buffer[5] === 0x74 &&
      buffer[6] === 0x79 &&
      buffer[7] === 0x70
    );
  }

  if (mime === 'video/webm') {
    // WEBM starts with EBML (1A 45 DF A3)
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x1a &&
      buffer[1] === 0x45 &&
      buffer[2] === 0xdf &&
      buffer[3] === 0xa3
    );
  }

  if (
    mime === 'video/ogg' ||
    mime === 'audio/ogg' ||
    mime === 'application/ogg'
  ) {
    // OGG starts with OggS (4F 67 67 53)
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x4f &&
      buffer[1] === 0x67 &&
      buffer[2] === 0x67 &&
      buffer[3] === 0x53
    );
  }

  // 2. Sanitize other upload types (e.g., text, pdf, json) to prevent XSS/injection:
  const content = buffer.toString('utf8').toLowerCase();

  const containsHtmlOrScript =
    content.includes('<script') ||
    content.includes('javascript:') ||
    content.includes('<html') ||
    content.includes('<body') ||
    content.includes('<svg') ||
    content.includes('<?xml') ||
    /<\s*iframe/i.test(content) ||
    /onload\s*=/i.test(content) ||
    /onerror\s*=/i.test(content);

  return !containsHtmlOrScript;
}
