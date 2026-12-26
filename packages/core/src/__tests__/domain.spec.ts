import { describe, expect, it } from '@jest/globals';
import {
  assembleKnowledgeGraph,
  canAuthorOrAdminAct,
  hasMinimumRole,
  isWorkspaceRole,
  normalizeWorkspaceRole,
  verifyFileSignature,
} from '../index.js';

describe('Domain helpers', () => {
  describe('verifyFileSignature', () => {
    it('accepts valid binary magic bytes and rejects mismatches', () => {
      const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
      const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
      const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
      const webp = new Uint8Array([
        0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
      ]);
      const mp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
      const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01]);
      const ogg = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00]);

      expect(verifyFileSignature(png, 'image/png')).toBe(true);
      expect(verifyFileSignature(png, 'image/jpeg')).toBe(false);
      expect(verifyFileSignature(jpeg, 'image/jpeg')).toBe(true);
      expect(verifyFileSignature(gif, 'image/gif')).toBe(true);
      expect(verifyFileSignature(webp, 'image/webp')).toBe(true);
      expect(verifyFileSignature(mp4, 'video/mp4')).toBe(true);
      expect(verifyFileSignature(webm, 'video/webm')).toBe(true);
      expect(verifyFileSignature(ogg, 'video/ogg')).toBe(true);
      expect(new TextDecoder().decode(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe('%PDF-');
      expect(verifyFileSignature(new Uint8Array(), 'text/plain')).toBe(false);
    });

    it('accepts extended image, video, audio, PDF (with XMP), and HTML signatures and rejects spoofs', () => {
      const encoder = new TextEncoder();
      const bmp = new Uint8Array([0x42, 0x4d, 0x00, 0x00]);
      const avif = new Uint8Array([0x00, 0x00, 0x00, 0x1c, 0x66, 0x74, 0x79, 0x70]);
      const mov = new Uint8Array([0x00, 0x00, 0x00, 0x08, 0x6d, 0x6f, 0x6f, 0x76]);
      const mkv = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f]);
      const avi = new Uint8Array([
        0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x41, 0x56, 0x49, 0x20,
      ]);
      const mp3Id3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00]);
      const mp3Sync = new Uint8Array([0xff, 0xfb, 0x90, 0x00]);
      const wav = new Uint8Array([
        0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
      ]);
      const pdfWithXmp = encoder.encode('%PDF-1.7\n<?xml version="1.0"?><x:xmpmeta/>');
      const fakePdf = encoder.encode('PK\x03\x04not-a-pdf');
      const htmlDoc = encoder.encode('<!doctype html><html><body><h1>Hi</h1></body></html>');
      const safeSvg = encoder.encode('<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');
      const unsafeSvg = encoder.encode('<svg><script>alert(1)</script></svg>');
      const unsafeSvgAttr = encoder.encode('<svg onload="alert(1)"></svg>');
      const binaryDocx = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]);

      expect(verifyFileSignature(bmp, 'image/bmp')).toBe(true);
      expect(verifyFileSignature(avif, 'image/avif')).toBe(true);
      expect(verifyFileSignature(mov, 'video/quicktime')).toBe(true);
      expect(verifyFileSignature(mkv, 'video/x-matroska')).toBe(true);
      expect(verifyFileSignature(avi, 'video/x-msvideo')).toBe(true);
      expect(verifyFileSignature(mp3Id3, 'audio/mpeg')).toBe(true);
      expect(verifyFileSignature(mp3Sync, 'audio/mpeg')).toBe(true);
      expect(verifyFileSignature(wav, 'audio/wav')).toBe(true);
      expect(verifyFileSignature(pdfWithXmp, 'application/pdf')).toBe(true);
      expect(verifyFileSignature(fakePdf, 'application/pdf')).toBe(false);
      expect(verifyFileSignature(htmlDoc, 'text/html; charset=utf-8')).toBe(true);
      expect(verifyFileSignature(new Uint8Array([0x3c, 0x00, 0x68]), 'text/html')).toBe(false);
      expect(verifyFileSignature(safeSvg, 'image/svg+xml')).toBe(true);
      expect(verifyFileSignature(unsafeSvg, 'image/svg+xml')).toBe(false);
      expect(verifyFileSignature(unsafeSvgAttr, 'image/svg+xml')).toBe(false);
      expect(
        verifyFileSignature(
          binaryDocx,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ),
      ).toBe(false);
    });

    it('rejects XSS payloads in text uploads and allows clean text', () => {
      const encoder = new TextEncoder();
      expect(
        verifyFileSignature(encoder.encode('hello world'), 'text/plain'),
      ).toBe(true);
      expect(
        verifyFileSignature(encoder.encode('<script>alert(1)</script>'), 'text/plain'),
      ).toBe(false);
      expect(
        verifyFileSignature(encoder.encode('<svg onload=alert(1)>'), 'application/octet-stream'),
      ).toBe(false);
      expect(
        verifyFileSignature(encoder.encode('<?xml version="1.0"?>'), 'text/plain'),
      ).toBe(false);
    });
  });

  describe('workspace-policy helpers', () => {
    it('evaluates role hierarchy accurately', () => {
      expect(isWorkspaceRole('owner')).toBe(true);
      expect(isWorkspaceRole('unknown')).toBe(false);
      expect(normalizeWorkspaceRole(undefined)).toBe('member');
      expect(normalizeWorkspaceRole('weird')).toBe('viewer');
      expect(hasMinimumRole('owner', 'admin')).toBe(true);
      expect(hasMinimumRole('member', 'admin')).toBe(false);
      expect(canAuthorOrAdminAct('admin', 'u2', 'u1')).toBe(true);
      expect(canAuthorOrAdminAct('member', 'u1', 'u1')).toBe(true);
      expect(canAuthorOrAdminAct('member', 'u2', 'u1')).toBe(false);
      expect(canAuthorOrAdminAct('viewer', 'u1', 'u1')).toBe(false);
    });
  });

  describe('assembleKnowledgeGraph', () => {
    it('assembles documents, tickets, fokeras, bubbles, arrows, and link counts', () => {
      const graph = assembleKnowledgeGraph({
        documents: [
          { id: 'doc_1', name: 'Architecture' },
          { id: 'doc_2', name: 'API Spec' },
        ],
        documentLinks: [
          { sourceId: 'doc_1', targetId: 'doc_2' },
          { sourceId: 'doc_2', targetId: 'doc_1' }, // reverse duplicate should dedup
          { sourceId: 'doc_1', targetId: 'doc_1' }, // self-loop ignored
        ],
        tickets: [{ id: 't_1', title: 'Build Kernel' }],
        ticketDocumentLinks: [{ ticketId: 't_1', documentId: 'doc_1' }],
        ticketFokeraLinks: [{ ticketId: 't_1', fokeraId: 'fok_1' }],
        fokeras: [{ id: 'fok_1', elementId: 'el_card_1', name: 'Core Idea' }],
        boardElements: [
          {
            id: 'bubble_1',
            type: 'bubble',
            data: { label: 'Cluster', meta: { linkedDocumentIds: ['doc_2'] } },
          },
          {
            id: 'el_card_1',
            type: 'card',
            parentId: 'bubble_1',
            data: { title: 'Core Idea Updated', meta: { linkedDocumentIds: ['doc_1'] } },
          },
          {
            id: 'arrow_1',
            type: 'arrow',
            data: {
              startBinding: { elementId: 'el_card_1' },
              endBinding: { elementId: 'bubble_1' },
            },
          },
          {
            id: 'deleted_el',
            type: 'card',
            isDeleted: true,
            data: { title: 'Ignored' },
          },
        ],
      });

      expect(graph.nodes.map((n) => n.id)).toEqual(
        expect.arrayContaining(['doc_1', 'doc_2', 't_1', 'fok_1', 'bubble_1']),
      );
      expect(graph.nodes.find((n) => n.id === 'deleted_el')).toBeUndefined();
      expect(graph.edges.filter((e) => e.relation === 'DOC_TO_DOC')).toHaveLength(1);
      expect(graph.edges).toEqual(
        expect.arrayContaining([
          { sourceId: 't_1', targetId: 'doc_1', relation: 'TICKET_TO_DOC' },
          { sourceId: 't_1', targetId: 'fok_1', relation: 'TICKET_TO_FOKERA' },
          { sourceId: 'fok_1', targetId: 'doc_1', relation: 'FOKERA_TO_DOC' },
          { sourceId: 'bubble_1', targetId: 'doc_2', relation: 'BUBBLE_TO_DOC' },
          { sourceId: 'bubble_1', targetId: 'fok_1', relation: 'BUBBLE_TO_FOKERA' },
          { sourceId: 'fok_1', targetId: 'bubble_1', relation: 'CANVAS_ARROW' },
        ]),
      );
      const doc1 = graph.nodes.find((n) => n.id === 'doc_1');
      expect(doc1?.linkCount).toBe(3);
    });
  });
});
