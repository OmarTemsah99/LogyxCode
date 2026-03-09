import { Block } from '@blocknote/core';

export interface MergeResult {
  mergedBlock: Block;
  conflict: boolean;
  baseBlock: Block | null;
  serverBlock: Block | null;
  clientBlock: Block | null;
}

/**
 * Applies a 3-way merge on a single block.
 * Uses diff-match-patch or heuristic block properties to merge without user intervention
 * if changes don't overlap. Otherwise returns conflict = true for the UI.
 *
 * Rules:
 * 1. If only client changed from base -> take client
 * 2. If only server changed from base -> take server
 * 3. If both changed:
 *    a. If changes are identical -> take either
 *    b. If changes are to different fields (e.g., props vs content) -> merge them
 *    c. If changes overlap in the same field (e.g., text content) -> mark conflict
 *
 * @param base The original block before any edits
 * @param server The current truth from the server
 * @param client The local dirty block
 */
export function mergeBlock(
  base: Block | undefined,
  server: Block | undefined,
  client: Block | undefined,
): MergeResult {
  // If block was deleted on server and client, it's gone.
  if (!server && !client) {
    return {
      mergedBlock: null as any,
      conflict: false,
      baseBlock: base || null,
      serverBlock: null,
      clientBlock: null,
    };
  }

  // If newly created by both simultaneously (same UUID, rare) or only by client
  if (!base) {
    if (server && client) {
      // Same ID created concurrently. Compare contents.
      if (JSON.stringify(server) === JSON.stringify(client)) {
        return {
          mergedBlock: client,
          conflict: false,
          baseBlock: null,
          serverBlock: server,
          clientBlock: client,
        };
      }
      return {
        mergedBlock: client,
        conflict: true,
        baseBlock: null,
        serverBlock: server,
        clientBlock: client,
      };
    }
    return {
      mergedBlock: client || server!,
      conflict: false,
      baseBlock: null,
      serverBlock: server || null,
      clientBlock: client || null,
    };
  }

  // If deleted by server, but client modified it -> Conflict (Orphan)
  if (!server && client) {
    const clientChanged = JSON.stringify(base) !== JSON.stringify(client);
    if (clientChanged) {
      return {
        mergedBlock: client,
        conflict: true,
        baseBlock: base,
        serverBlock: null,
        clientBlock: client,
      };
    }
    // Client didn't change it, let it be deleted.
    return {
      mergedBlock: null as any,
      conflict: false,
      baseBlock: base,
      serverBlock: null,
      clientBlock: client,
    };
  }

  // If deleted by client, but server modified it -> Conflict (Local Delete vs Remote Update)
  if (server && !client) {
    const serverChanged = JSON.stringify(base) !== JSON.stringify(server);
    if (serverChanged) {
      return {
        mergedBlock: server,
        conflict: true,
        baseBlock: base,
        serverBlock: server,
        clientBlock: null,
      };
    }
    // Server didn't change it, let client delete it.
    return {
      mergedBlock: null as any,
      conflict: false,
      baseBlock: base,
      serverBlock: server,
      clientBlock: null,
    };
  }

  // Both exist.
  const s = server!;
  const c = client!;

  const serverChanged = JSON.stringify(base) !== JSON.stringify(s);
  const clientChanged = JSON.stringify(base) !== JSON.stringify(c);

  if (!serverChanged && clientChanged) {
    return {
      mergedBlock: c,
      conflict: false,
      baseBlock: base,
      serverBlock: s,
      clientBlock: c,
    };
  }
  if (serverChanged && !clientChanged) {
    return {
      mergedBlock: s,
      conflict: false,
      baseBlock: base,
      serverBlock: s,
      clientBlock: c,
    };
  }
  if (!serverChanged && !clientChanged) {
    return {
      mergedBlock: c,
      conflict: false,
      baseBlock: base,
      serverBlock: s,
      clientBlock: c,
    };
  }

  // BOTH changed.
  if (JSON.stringify(s) === JSON.stringify(c)) {
    return {
      mergedBlock: c,
      conflict: false,
      baseBlock: base,
      serverBlock: s,
      clientBlock: c,
    };
  }

  // For complex merge, we check if changes are in orthogonal fields.
  // Block fields: id, type, props, content, children.
  let mergedProps = { ...base.props };
  let mergedContent = Array.isArray(base.content)
    ? [...base.content]
    : base.content;
  let conflictProps = false;
  let conflictContent = false;

  // Primitive prop merge
  if (JSON.stringify(s.props) !== JSON.stringify(c.props)) {
    // If only one changed from base
    const sPropsChanged =
      JSON.stringify(s.props) !== JSON.stringify(base.props);
    const cPropsChanged =
      JSON.stringify(c.props) !== JSON.stringify(base.props);
    if (sPropsChanged && !cPropsChanged) {
      mergedProps = { ...s.props };
    } else if (!sPropsChanged && cPropsChanged) {
      mergedProps = { ...c.props };
    } else {
      // Both changed props, hard to merge cleanly without deep prop diff
      conflictProps = true;
    }
  }

  // Primitive content merge
  if (JSON.stringify(s.content) !== JSON.stringify(c.content)) {
    const sContentChanged =
      JSON.stringify(s.content) !== JSON.stringify(base.content);
    const cContentChanged =
      JSON.stringify(c.content) !== JSON.stringify(base.content);
    if (sContentChanged && !cContentChanged) {
      mergedContent = Array.isArray(s.content) ? [...s.content] : s.content;
    } else if (!sContentChanged && cContentChanged) {
      mergedContent = Array.isArray(c.content) ? [...c.content] : c.content;
    } else {
      // Both changed content.
      // Text block conflict -> Requires Yjs or manual resolution
      conflictContent = true;
    }
  }

  // If type changed on both -> Conflict
  let typeConflict = false;
  let mergedType = base.type;
  if (s.type !== c.type) {
    if (s.type !== base.type && c.type === base.type) {
      mergedType = s.type;
    } else if (c.type !== base.type && s.type === base.type) {
      mergedType = c.type;
    } else {
      typeConflict = true;
    }
  }

  if (conflictProps || conflictContent || typeConflict) {
    return {
      mergedBlock: c, // return client as placeholder, but flag conflict
      conflict: true,
      baseBlock: base,
      serverBlock: s,
      clientBlock: c,
    };
  }

  return {
    mergedBlock: {
      ...c, // take client layout
      type: mergedType,
      props: mergedProps,
      content: mergedContent as any,
    } as unknown as Block,
    conflict: false,
    baseBlock: base,
    serverBlock: s,
    clientBlock: c,
  };
}
