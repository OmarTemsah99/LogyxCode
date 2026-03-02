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
