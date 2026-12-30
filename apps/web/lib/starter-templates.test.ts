import {
  compareFractionalIndex,
  resolveArrowEndpoints,
  type ArrowElement,
  type CanvasElement,
} from '@logyx/canvas-core';
import { boardElementRowToCanvasElement } from '@/components/ThoughtsBoard/v2/graphqlPersistenceAdapter';
import { extractDocumentLinks } from './extract-document-links';
import {
  STARTER_TEMPLATES,
  buildStarterBoardElements,
  buildStarterBoardOps,
  getStarterTemplate,
  resolveDocumentBlocks,
  resolveKanbanColumnId,
  type StarterDocumentRef,
} from './starter-templates';

const VALID_BLOCK_TYPES = new Set([
  'heading',
  'paragraph',
  'bulletListItem',
  'checkListItem',
  'codeBlock',
]);

describe('starter-templates', () => {
  it('defines valid folder hierarchies, unique document keys, and initialDocumentKey for every template', () => {
    expect(STARTER_TEMPLATES).toHaveLength(3);

    for (const template of STARTER_TEMPLATES) {
      const folderKeys = new Set(template.folders.map((folder) => folder.key));
      for (const folder of template.folders) {
        if (folder.parentKey) {
          expect(folderKeys.has(folder.parentKey)).toBe(true);
        }
      }

      const docKeys = template.documents.map((doc) => doc.key);
      expect(new Set(docKeys).size).toBe(docKeys.length);
      expect(docKeys).toContain(template.initialDocumentKey);
      expect(template.meta.highlights.length).toBeGreaterThan(0);

      for (const doc of template.documents) {
        if (doc.folderKey !== null) {
          expect(folderKeys.has(doc.folderKey)).toBe(true);
        }
      }

      for (const ticket of template.tickets) {
        for (const docKey of ticket.linkedDocKeys) {
          expect(docKeys).toContain(docKey);
        }
      }
    }
  });

  it('covers all four Kanban columns across every starter template', () => {
    for (const template of STARTER_TEMPLATES) {
      const usedColumns = new Set(template.tickets.map((t) => t.column));
      expect(usedColumns).toEqual(
        new Set(['todo', 'in_progress', 'in_review', 'completed']),
      );
    }
  });

  it('resolves BlockNote blocks with clickable documentMention pills matching extractDocumentLinks', () => {
    const engineering = getStarterTemplate('engineering-architecture');
    const docMap = new Map<string, StarterDocumentRef>(
      engineering.documents.map((doc, idx) => [
        doc.key,
        { id: `doc-${idx + 1}`, name: doc.name },
      ]),
    );

    const readme = engineering.documents.find((doc) => doc.key === 'readme');
    expect(readme).toBeDefined();

    const { content, linkedDocIds } = resolveDocumentBlocks(
      readme!.key,
      readme!.blocks,
      docMap,
    );

    expect(content.length).toBe(readme!.blocks.length);
    for (const block of content) {
      expect(VALID_BLOCK_TYPES.has(block.type)).toBe(true);
    }

    const extracted = extractDocumentLinks(content);
    expect(new Set(extracted)).toEqual(new Set(linkedDocIds));
    expect(linkedDocIds.length).toBe(5);
    expect(linkedDocIds).not.toContain(docMap.get('readme')!.id);
  });

  it('falls back to bold text when a document mention key is unresolved', () => {
    const resolved = resolveDocumentBlocks(
      'doc-a',
      [{ kind: 'paragraph', content: [{ mention: 'missing-doc' }] }],
      new Map(),
    );

    expect(resolved.linkedDocIds).toEqual([]);
    expect(resolved.content[0]?.content[0]).toEqual({
      type: 'text',
      text: 'missing-doc',
      styles: { bold: true },
    });
  });

  it('builds valid Canvas v2 board ops with zero legacy fokera types, ordered indices, and bound arrows', () => {
    for (const template of STARTER_TEMPLATES) {
      const elements = buildStarterBoardElements(template.meta.id, 'test');
      const ops = buildStarterBoardOps(template.meta.id, 'test');

      expect(ops.length).toBe(elements.length);
      expect(ops.length).toBeGreaterThanOrEqual(6);

      const elementMap = new Map<string, CanvasElement>();
      for (let i = 0; i < ops.length; i += 1) {
        const op = ops[i]!;
        expect(op.type).not.toBe('fokera');
        expect(op.isDeleted).toBe(false);

        const data = op.data as Record<string, unknown>;
        const style = data.style as Record<string, unknown>;
        expect(typeof style.stroke).toBe('string');
        expect(typeof style.fill).toBe('string');

        if (i > 0) {
          expect(compareFractionalIndex(ops[i - 1]!.index, op.index)).toBeLessThan(0);
        }

        if (op.parentId) {
          expect(elementMap.has(op.parentId)).toBe(true);
        }

        const roundTripped = boardElementRowToCanvasElement({
          id: op.id,
          thoughtsBoardId: 'board-1',
          type: op.type,
          parentId: op.parentId ?? null,
          index: op.index,
          data: op.data,
          version: op.version,
          versionNonce: op.versionNonce,
          seq: i + 1,
          isDeleted: false,
          createdById: 'user-1',
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        elementMap.set(roundTripped.id, roundTripped);
      }

      const arrows = Array.from(elementMap.values()).filter(
        (el): el is ArrowElement => el.type === 'arrow',
      );
      expect(arrows.length).toBeGreaterThanOrEqual(2);

      for (const arrow of arrows) {
        expect(arrow.startBinding).not.toBeNull();
        expect(arrow.endBinding).not.toBeNull();
        expect(elementMap.has(arrow.startBinding!.elementId)).toBe(true);
        expect(elementMap.has(arrow.endBinding!.elementId)).toBe(true);
        expect(resolveArrowEndpoints(arrow, elementMap)).not.toBeNull();
      }
    }
  });

  it('resolves Kanban columns by ID prefix, name, and positional fallback', () => {
    const prefixedCols = [
      { id: 'col_todo_1', name: 'Backlog', position: 0 },
      { id: 'col_inp_1', name: 'Active', position: 1 },
      { id: 'col_rev_1', name: 'QA', position: 2 },
      { id: 'col_cmp_1', name: 'Shipped', position: 3 },
    ];
    expect(resolveKanbanColumnId('todo', prefixedCols)).toBe('col_todo_1');
    expect(resolveKanbanColumnId('in_progress', prefixedCols)).toBe('col_inp_1');
    expect(resolveKanbanColumnId('in_review', prefixedCols)).toBe('col_rev_1');
    expect(resolveKanbanColumnId('completed', prefixedCols)).toBe('col_cmp_1');

    const namedCols = [
      { id: 'c1', name: 'To Do', position: 0 },
      { id: 'c2', name: 'In Progress', position: 1 },
      { id: 'c3', name: 'Review', position: 2 },
      { id: 'c4', name: 'Done', position: 3 },
    ];
    expect(resolveKanbanColumnId('todo', namedCols)).toBe('c1');
    expect(resolveKanbanColumnId('in_progress', namedCols)).toBe('c2');
    expect(resolveKanbanColumnId('in_review', namedCols)).toBe('c3');
    expect(resolveKanbanColumnId('completed', namedCols)).toBe('c4');

    const customCols = [
      { id: 'x1', name: 'Alpha', position: 0 },
      { id: 'x2', name: 'Beta', position: 1 },
    ];
    expect(resolveKanbanColumnId('todo', customCols)).toBe('x1');
    expect(resolveKanbanColumnId('completed', customCols)).toBe('x2');
    expect(resolveKanbanColumnId('todo', [])).toBeUndefined();
  });
});
