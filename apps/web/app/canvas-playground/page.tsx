import { DynamicCanvasPlayground } from '@/components/ThoughtsBoard/v2/DynamicCanvasPlayground';
import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Canvas Engine Playground | LogyxCode',
  description: 'Interactive playground for the custom @logyx/canvas-core engine.',
};

export default function CanvasPlaygroundPage(): React.ReactElement {
  return <DynamicCanvasPlayground />;
}
