import { describe, it, expect } from '@jest/globals';
import { extractDocumentLinks } from './extract-document-links.js';

describe('extractDocumentLinks', () => {
  it('should return an empty array for null input', () => {
    // @ts-expect-error testing invalid input
    expect(extractDocumentLinks(null)).toEqual([]);
  });

  it('should return an empty array for undefined input', () => {
    // @ts-expect-error testing invalid input
    expect(extractDocumentLinks(undefined)).toEqual([]);
  });

  it('should return an empty array for an empty object', () => {
    // @ts-expect-error testing invalid input
    expect(extractDocumentLinks({})).toEqual([]);
  });

  it('should return an empty array for an empty array', () => {
    expect(extractDocumentLinks([])).toEqual([]);
  });

  it('should extract document mentions from valid blocks', () => {
    const blocks = [
      {
        id: '1',
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Hello world' },
          {
            type: 'documentMention',
            props: { documentId: 'doc_123' },
          },
        ],
      },
      {
        id: '2',
        type: 'heading',
        content: [
          {
            type: 'documentMention',
            props: { documentId: 'doc_456' },
          },
        ],
        children: [
          {
            id: '3',
            type: 'paragraph',
            content: [
              {
                type: 'documentMention',
                props: { documentId: 'doc_123' }, // Duplicate
              },
            ],
          },
        ],
      },
    ];

    const result = extractDocumentLinks(blocks);
    expect(result).toContain('doc_123');
    expect(result).toContain('doc_456');
    expect(result).toHaveLength(2);
  });

  it('should handle blocks with no content or children gracefully', () => {
    const blocks = [
      {
        id: '1',
        type: 'paragraph',
      },
    ];
    expect(extractDocumentLinks(blocks)).toEqual([]);
  });
});
