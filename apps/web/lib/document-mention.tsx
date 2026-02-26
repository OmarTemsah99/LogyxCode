import { createReactInlineContentSpec } from '@blocknote/react';
import { useActiveDocument } from '../components/active-document-context';
import { useRouter, useSearchParams } from 'next/navigation';

/**
 * @component DocumentMentionComponent
 * @description The React component used to render a document mention inline.
 * It uses client-side navigation to prevent full-page reloads and preserves
 * current project/folder context.
 */
const DocumentMentionComponent = ({
  documentId,
  documentName,
}: {
  documentId: string;
  documentName: string;
}) => {
  const { setActiveDocumentId } = useActiveDocument();
  const router = useRouter();
  const searchParams = useSearchParams();

  return (
    <span
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();

        setActiveDocumentId(documentId);

        // Update URL search params while preserving existing ones (like projectId)
        const params = new URLSearchParams(searchParams.toString());
        params.set('documentId', documentId);
        router.push(`?${params.toString()}`);
      }}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded text-sm bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300 hover:bg-indigo-200 dark:hover:bg-indigo-900/70 transition-colors cursor-pointer"
      contentEditable={false}
    >
      <span className="opacity-70">📄</span>
      <span className="font-medium">{documentName}</span>
    </span>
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
        />
      );
    },
  },
);
