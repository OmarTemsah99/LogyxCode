import { defaultProps } from '@blocknote/core';
import { createReactBlockSpec } from '@blocknote/react';
import {
  InfoIcon,
  LightbulbIcon,
  AlertOctagonIcon,
  AlertTriangleIcon,
  StarIcon,
} from 'lucide-react';

/**
 * Custom Info block for BlockNote.
 * Support types: info, tip, important, warning, danger.
 * Based on https://www.blocknotejs.org/docs/features/custom-schemas/custom-blocks
 */

export const InfoBlock = createReactBlockSpec(
  {
    type: 'info',
    propSchema: {
      ...defaultProps,
      type: {
        default: 'info',
        values: ['info', 'tip', 'important', 'warning', 'danger'],
      },
      title: {
        default: '',
      },
    },
    content: 'inline',
  },
  {
    render: (props: {
      block: {
        props: {
          type: 'info' | 'tip' | 'important' | 'warning' | 'danger';
          title: string;
        };
      };
      contentRef: (el: HTMLDivElement | null) => void;
    }) => {
      const infoType = props.block.props.type;
      const title = props.block.props.title;

      const styles = {
        info: {
          bg: 'bg-blue-500/10',
          border: 'border-blue-500/50',
          text: 'text-blue-700 dark:text-blue-400',
          icon: <InfoIcon className="w-4 h-4" />,
          defaultTitle: 'Info',
        },
        tip: {
          bg: 'bg-emerald-500/10',
          border: 'border-emerald-500/50',
          text: 'text-emerald-700 dark:text-emerald-400',
          icon: <LightbulbIcon className="w-4 h-4" />,
          defaultTitle: 'Tip',
        },
        important: {
          bg: 'bg-purple-500/10',
          border: 'border-purple-500/50',
          text: 'text-purple-700 dark:text-purple-400',
          icon: <StarIcon className="w-4 h-4" />,
          defaultTitle: 'Important',
        },
        warning: {
          bg: 'bg-amber-500/10',
          border: 'border-amber-500/50',
          text: 'text-amber-700 dark:text-amber-400',
          icon: <AlertTriangleIcon className="w-4 h-4" />,
          defaultTitle: 'Warning',
        },
        danger: {
          bg: 'bg-red-500/10',
          border: 'border-red-500/50',
          text: 'text-red-700 dark:text-red-400',
          icon: <AlertOctagonIcon className="w-4 h-4" />,
          defaultTitle: 'Danger',
        },
      }[infoType as 'info' | 'tip' | 'important' | 'warning' | 'danger'];

      return (
        <div
          className={`group w-full flex flex-col gap-2 p-3 border rounded-lg transition-colors ${styles.bg} ${styles.border}`}
        >
          <div className="flex items-center gap-2">
            <div className={`${styles.text} shrink-0`}>{styles.icon}</div>
            <div
              className={`font-bold text-sm uppercase tracking-wider ${styles.text}`}
            >
              {title || styles.defaultTitle}
            </div>
          </div>
          <div
            className="flex-1 px-1 text-sm leading-relaxed text-foreground"
            ref={props.contentRef}
          />
        </div>
      );
    },
  },
);
