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
      expect(verifyFileSignature(new Uint8Array(), 'text/plain')).toBe(false);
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
