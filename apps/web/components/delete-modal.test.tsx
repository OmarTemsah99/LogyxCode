/**
 * @jest-environment jsdom
 */
import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { DeleteModal } from './delete-modal';

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

describe('DeleteModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders a selectable item name outside select-none, supports copy, shows custom description, and confirms on exact match', async () => {
    const longName = 'Release Notes — LogyxCode Architecture (2026-12-26)';
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const onConfirm = jest.fn();

    render(
      <TooltipProvider>
        <DeleteModal
          isOpen
          onClose={jest.fn()}
          onConfirm={onConfirm}
          itemName={longName}
          title="Delete Folder"
          description="This moves the item to Trash (restorable within 7 days)."
        />
      </TooltipProvider>,
    );

    expect(
      screen.getByText(
        /This moves the item to Trash \(restorable within 7 days\)\./,
      ),
    ).toBeInTheDocument();

    const nameChip = screen.getByTestId('delete-modal-item-name');
    expect(nameChip).toHaveTextContent(longName);
    expect(nameChip).toHaveClass('select-all');
    expect(nameChip.parentElement).toHaveClass('items-center');
    expect(nameChip.closest('.select-none')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Copy name' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(longName);
      expect(toast.success).toHaveBeenCalledWith('Copied name to clipboard');
    });

    const deleteButton = screen.getByRole('button', { name: 'Delete' });
    expect(deleteButton).toBeDisabled();

    const input = screen.getByPlaceholderText(longName);
    fireEvent.change(input, { target: { value: longName } });
    expect(deleteButton).not.toBeDisabled();

    fireEvent.click(deleteButton);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('defaults description to permanent warning when omitted', () => {
    render(
      <TooltipProvider>
        <DeleteModal
          isOpen
          onClose={jest.fn()}
          onConfirm={jest.fn()}
          itemName="My Workspace"
          title="Delete Workspace"
        />
      </TooltipProvider>,
    );

    expect(
      screen.getByText(/This action cannot be undone\./),
    ).toBeInTheDocument();
  });
});
