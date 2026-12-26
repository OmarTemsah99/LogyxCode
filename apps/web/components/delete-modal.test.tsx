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

    const alertDialog = screen.getByRole('alertdialog');
    expect(alertDialog).toHaveAccessibleName('Delete Folder');
    expect(alertDialog).toHaveAccessibleDescription(
      'This moves the item to Trash (restorable within 7 days). To confirm, enter the name below:',
    );

    expect(
      screen.getByText(
        /This moves the item to Trash \(restorable within 7 days\)\./,
      ),
    ).toBeInTheDocument();

    const nameChip = screen.getByTestId('delete-modal-item-name');
    expect(nameChip).toHaveTextContent(longName);
    expect(nameChip).toHaveClass('select-all');
    expect(nameChip).toHaveClass('wrap-anywhere');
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
    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(
      screen.queryByText(/Name does not match\./),
    ).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'Wrong Name' } });
    expect(deleteButton).toBeDisabled();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'confirmName-hint');
    expect(
      screen.getByText(
        'Name does not match. Enter the exact name shown above.',
      ),
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { value: longName } });
    expect(deleteButton).not.toBeDisabled();
    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(
      screen.queryByText(/Name does not match\./),
    ).not.toBeInTheDocument();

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

    const alertDialog = screen.getByRole('alertdialog');
    expect(alertDialog).toHaveAccessibleName('Delete Workspace');
    expect(alertDialog).toHaveAccessibleDescription(
      'This action cannot be undone. To confirm, enter the name below:',
    );
  });

  it('shows mismatch hint only while typed input is non-empty and hides loading duplicate margin', () => {
    render(
      <TooltipProvider>
        <DeleteModal
          isOpen
          onClose={jest.fn()}
          onConfirm={jest.fn()}
          itemName="Secret Doc"
          title="Delete Document"
          isLoading
        />
      </TooltipProvider>,
    );

    expect(screen.getByRole('button', { name: /Deleting/ })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /Deleting/ }).querySelector('svg'),
    ).not.toHaveClass('mr-2');
    expect(
      screen.queryByText(/Name does not match\./),
    ).not.toBeInTheDocument();
  });
});
