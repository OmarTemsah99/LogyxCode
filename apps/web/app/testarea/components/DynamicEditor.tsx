'use client';

/**
 * @file DynamicEditor.tsx
 * @description Dynamic import wrapper for the BlockNote editor.
 * BlockNote is client-only and must not be server-side rendered.
 */

import dynamic from 'next/dynamic';

const Editor = dynamic(() => import('./Editor'), { ssr: false });

export default Editor;
