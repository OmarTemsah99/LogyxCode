/**
 * Triggers a browser download of the document as a Markdown file.
 */
export function exportAsMarkdown(name: string, rawContent: string): void {
  const blob = new Blob([rawContent], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${name}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Opens the browser print dialog scoped to a single DOM element.
 * Injects a `@media print` style tag that hides everything except the target
 * element, triggers `window.print()`, then removes the injected style.
 */
export function exportAsPDF(name: string, contentElementId: string): void {
  const styleId = '__logyx-print-override';

  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = `
    @media print {
      body > *:not(#${contentElementId}) { display: none !important; }
      #${contentElementId} { display: block !important; }
    }
  `;

  const previousTitle = document.title;
  document.title = name;
  document.head.appendChild(style);

  window.print();

  document.title = previousTitle;
  document.head.removeChild(style);
}
