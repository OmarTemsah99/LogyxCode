import { createReactInlineContentSpec } from '@blocknote/react';

/**
 * @component DocumentMentionComponent
 * @description The React component used to render a document mention inline.
 * It uses client-side navigation to prevent full-page reloads and preserves
 * current project/folder context.
 */
const DocumentMentionComponent = ({
  documentId,
  documentName,
  onClick,
}: {
  documentId: string;
  documentName: string;
  onClick?: (id: string) => void;
}) => {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();

        if (onClick) {
          onClick(documentId);
        }
      }}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded text-sm bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300 hover:bg-indigo-200 dark:hover:bg-indigo-900/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:focus-visible:ring-indigo-400"
      contentEditable={false}
      aria-label={`Go to document ${documentName}`}
    >
      <span className="font-medium">{documentName}</span>
    </button>
  );
};

/**
 * @variable DocumentMention
 * @description BlockNote custom inline content specification for document mentions.
 * It stores the target document's ID and name, and renders via `DocumentMentionComponent`.
 */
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
    }) => {
      return (
        <DocumentMentionComponent
          documentId={props.inlineContent.props.documentId}
          documentName={props.inlineContent.props.documentName}
          onClick={(id) => {
            // Let the top-level app handle navigation, since BlockNote components lose context
            const currentUrl = new URL(window.location.href);
            currentUrl.searchParams.set('documentId', id);
            window.history.pushState({}, '', currentUrl);
            window.dispatchEvent(new Event('popstate'));
          }}
        />
      );
    },
  },
);
