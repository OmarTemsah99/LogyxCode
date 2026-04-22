import { describe, it, expect } from '@jest/globals';
import { extractImageUrls } from './extract-image-urls';

describe('extractImageUrls', () => {
  it('should extract URLs from a single image block', () => {
    const content = [
      {
        type: 'image',
        props: {
          url: 'https://example.com/image.png',
        },
      },
    ];
    expect(extractImageUrls(content)).toEqual([
      'https://example.com/image.png',
    ]);
  });

  it('should extract URLs from video, file, and audio blocks', () => {
    const content = [
      {
        type: 'video',
        props: { url: 'https://example.com/video.mp4' },
      },
      {
        type: 'file',
        props: { url: 'https://example.com/document.pdf' },
      },
      {
        type: 'audio',
        props: { url: 'https://example.com/audio.mp3' },
      },
    ];
    expect(extractImageUrls(content)).toEqual([
      'https://example.com/video.mp4',
      'https://example.com/document.pdf',
      'https://example.com/audio.mp3',
    ]);
  });

  it('should extract URLs recursively from nested blocks', () => {
    const content = [
      {
        type: 'paragraph',
        children: [
          {
            type: 'image',
            props: { url: 'https://example.com/nested.png' },
          },
        ],
      },
      {
        type: 'image',
        props: { url: 'https://example.com/top-level.png' },
      },
    ];
    expect(extractImageUrls(content)).toEqual([
      'https://example.com/nested.png',
      'https://example.com/top-level.png',
    ]);
  });

  it('should return unique URLs if duplicates exist', () => {
    const content = [
      {
        type: 'image',
        props: { url: 'https://example.com/dup.png' },
      },
      {
        type: 'image',
        props: { url: 'https://example.com/dup.png' },
      },
    ];
    expect(extractImageUrls(content)).toEqual(['https://example.com/dup.png']);
  });

  it('should handle null or undefined content', () => {
    expect(extractImageUrls(null)).toEqual([]);
    expect(extractImageUrls(undefined)).toEqual([]);
  });

  it('should handle content that is not an array', () => {
    expect(extractImageUrls({})).toEqual([]);
    expect(extractImageUrls('string' as any)).toEqual([]);
    expect(extractImageUrls(123 as any)).toEqual([]);
  });

  it('should skip blocks that are not objects or are null', () => {
    const content = [
      null,
      undefined,
      'string',
      123,
      { type: 'image', props: { url: 'ok.png' } },
    ];
    expect(extractImageUrls(content)).toEqual(['ok.png']);
  });

  it('should skip blocks missing props or url', () => {
    const content = [
      { type: 'image' },
      { type: 'image', props: {} },
      { type: 'image', props: { url: null } },
      { type: 'image', props: { url: '' } },
    ];
    expect(extractImageUrls(content)).toEqual([]);
  });

  it('should skip blocks where url is not a string', () => {
    const content = [
      { type: 'image', props: { url: 123 } },
      { type: 'image', props: { url: {} } },
    ];
    expect(extractImageUrls(content)).toEqual([]);
  });

  it('should ignore blocks of other types', () => {
    const content = [
      {
        type: 'paragraph',
        props: { url: 'https://example.com/not-image.png' },
      },
      { type: 'heading', props: { url: 'https://example.com/not-image.png' } },
    ];
    expect(extractImageUrls(content)).toEqual([]);
  });
});
