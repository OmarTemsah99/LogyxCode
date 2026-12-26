import { TicketPriority } from '@/src/gql/graphql';
import {
  PRIORITY_META,
  PRIORITY_OPTIONS,
  getPriorityColor,
  getPriorityMeta,
  parseLocalDate,
  toLocalDateInputValue,
} from './ticket-dialog.types';

describe('ticket-dialog.types', () => {
  it('initializes PRIORITY_OPTIONS cleanly with colors matching PRIORITY_META', () => {
    expect(PRIORITY_OPTIONS).toHaveLength(4);
    expect(PRIORITY_OPTIONS).toEqual([
      {
        label: 'Low',
        value: TicketPriority.Low,
        color: PRIORITY_META.low?.hex,
      },
      {
        label: 'Medium',
        value: TicketPriority.Medium,
        color: PRIORITY_META.medium?.hex,
      },
      {
        label: 'High',
        value: TicketPriority.High,
        color: PRIORITY_META.high?.hex,
      },
      {
        label: 'Urgent',
        value: TicketPriority.Urgent,
        color: PRIORITY_META.urgent?.hex,
      },
    ]);
  });

  it('falls back to default metadata and color for unknown priorities', () => {
    expect(getPriorityMeta('UNKNOWN')).toEqual({
      label: 'Medium',
      hex: '#94a3b8',
      badgeClass: 'bg-muted text-foreground border-border',
      dotClass: 'bg-muted-foreground',
    });
    expect(getPriorityColor('UNKNOWN')).toBe('#94a3b8');
  });

  it('parses ISO date-only strings as local midnight without UTC day shift', () => {
    const fromDateOnly = parseLocalDate('2026-12-26');
    expect(fromDateOnly).not.toBeNull();
    expect(fromDateOnly?.getFullYear()).toBe(2026);
    expect(fromDateOnly?.getMonth()).toBe(11);
    expect(fromDateOnly?.getDate()).toBe(26);
    expect(fromDateOnly?.getHours()).toBe(0);

    const fromUtcMidnight = parseLocalDate('2026-12-26T00:00:00.000Z');
    expect(fromUtcMidnight).not.toBeNull();
    expect(fromUtcMidnight?.getFullYear()).toBe(2026);
    expect(fromUtcMidnight?.getMonth()).toBe(11);
    expect(fromUtcMidnight?.getDate()).toBe(26);
    expect(fromUtcMidnight?.getHours()).toBe(0);
  });

  it('formats dates into local YYYY-MM-DD input values', () => {
    expect(toLocalDateInputValue('2026-12-26')).toBe('2026-12-26');
    expect(toLocalDateInputValue('2026-12-26T00:00:00.000Z')).toBe(
      '2026-12-26',
    );
    expect(toLocalDateInputValue(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toLocalDateInputValue(null)).toBe('');
    expect(toLocalDateInputValue('not-a-date')).toBe('');
  });
});
