import { createReactInlineContentSpec } from '@blocknote/react';

export const DocumentMention = createReactInlineContentSpec(
  {
    type: 'documentMention',
    propSchema: {
      documentId: {
        default: '',
      },
      documentName: {
        default: 'Untitled',
      },
    },
    content: 'none',
  },
  {
    render: (props: {
      inlineContent: { props: { documentId: string; documentName: string } };
    }) => (
      <a
        href={`?documentId=${props.inlineContent.props.documentId}`}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded text-sm bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300 hover:bg-indigo-200 dark:hover:bg-indigo-900/70 transition-colors cursor-pointer"
        contentEditable={false}
      >
        <span className="opacity-70">📄</span>
        <span className="font-medium">
          {props.inlineContent.props.documentName}
        </span>
      </a>
    ),
  },
);
