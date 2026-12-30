import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WorkspaceWelcomeDashboard } from './workspace-welcome-dashboard';

const mockPush = jest.fn();
const mockSeedStarterTemplate = jest.fn();
const mockCreateDocument = jest.fn();
const mockApolloClient = { query: jest.fn(), mutate: jest.fn() };

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams('projectId=proj-1'),
}));

jest.mock('@apollo/client/react', () => ({
  useApolloClient: () => mockApolloClient,
  useMutation: () => [mockCreateDocument, { loading: false }],
}));

jest.mock('./workspace-context', () => ({
  useWorkspace: () => ({ workspaceId: 'ws-1' }),
}));

jest.mock('./mascot/LogyMascot', () => ({
  LogyMascot: () => <div data-testid="logy-mascot" />,
}));

jest.mock('../lib/seed-starter-template', () => ({
  seedStarterTemplate: (...args: unknown[]) => mockSeedStarterTemplate(...args),
}));

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

describe('WorkspaceWelcomeDashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  it('renders all three starter templates and marks Engineering Architecture as Recommended', () => {
    render(
      <WorkspaceWelcomeDashboard projectId="proj-1" onDismiss={jest.fn()} />,
    );

    expect(screen.getByText('Engineering Architecture')).toBeTruthy();
    expect(screen.getByText('Product Launch Hub')).toBeTruthy();
    expect(screen.getByText('Personal Second Brain')).toBeTruthy();
    expect(screen.getByText('Recommended')).toBeTruthy();
  });

  it('seeds the selected starter template, persists onboarding completion, and routes to the initial document', async () => {
    mockSeedStarterTemplate.mockResolvedValue({
      initialDocumentId: 'doc-readme-1',
      folderCount: 3,
      documentCount: 6,
      boardElementCount: 13,
      ticketCount: 5,
    });

    render(
      <WorkspaceWelcomeDashboard projectId="proj-1" onDismiss={jest.fn()} />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Use Engineering Architecture/i }),
    );

    await waitFor(() => {
      expect(mockSeedStarterTemplate).toHaveBeenCalledWith(
        expect.objectContaining({
          apolloClient: mockApolloClient,
          workspaceId: 'ws-1',
          projectId: 'proj-1',
          templateId: 'engineering-architecture',
        }),
      );
    });

    await waitFor(() => {
      expect(
        localStorage.getItem('logyxcode_onboarding_completed_proj-1'),
      ).toBe('true');
      expect(mockPush).toHaveBeenCalledWith(
        '?projectId=proj-1&documentId=doc-readme-1',
      );
    });
  });
});
