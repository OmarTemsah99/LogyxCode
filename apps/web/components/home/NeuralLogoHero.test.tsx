import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import NeuralLogoHero, { PRIMARY_NEURAL_NODES } from './NeuralLogoHero';

const mockPush = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

jest.mock('../../lib/auth-client', () => ({
  useSession: jest.fn(() => ({ data: null })),
}));

jest.mock('motion/react', () => {
  const actual = jest.requireActual('motion/react');
  return {
    ...actual,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => (
      <>{children}</>
    ),
  };
});

describe('NeuralLogoHero (Full-Screen Neural Network OS)', () => {
  beforeEach(() => {
    mockPush.mockClear();

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
      })),
    });

    Object.defineProperty(window, 'IntersectionObserver', {
      writable: true,
      value: jest.fn().mockImplementation(() => ({
        observe: jest.fn(),
        unobserve: jest.fn(),
        disconnect: jest.fn(),
      })),
    });

    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      writable: true,
      value: jest.fn(() => Promise.resolve()),
    });

    Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
      configurable: true,
      writable: true,
      value: jest.fn(),
    });
  });

  it('should render all 14 symmetric circular neural layer nodes centered on the logo vertices', () => {
    render(
      <NeuralLogoHero isAuthenticated={false} onTriggerTour={jest.fn()} />,
    );

    expect(PRIMARY_NEURAL_NODES).toHaveLength(14);
    expect(
      PRIMARY_NEURAL_NODES.filter((n) => n.hemisphere === 'left'),
    ).toHaveLength(7);
    expect(
      PRIMARY_NEURAL_NODES.filter((n) => n.hemisphere === 'right'),
    ).toHaveLength(7);
    for (const node of PRIMARY_NEURAL_NODES) {
      expect(
        screen.getByLabelText(`Open ${node.label} layer (${node.badge})`),
      ).toBeInTheDocument();
    }
  });

  it('should navigate directly to /docs, /privacy, /terms, and /changelog when clicking direct-route nodes', () => {
    render(
      <NeuralLogoHero isAuthenticated={false} onTriggerTour={jest.fn()} />,
    );

    fireEvent.click(
      screen.getByLabelText('Open Documentation Hub layer (Guides & MCP Ref)'),
    );
    expect(mockPush).toHaveBeenCalledWith('/docs');

    fireEvent.click(
      screen.getByLabelText('Open Privacy & Security layer (Zero-Trust Data)'),
    );
    expect(mockPush).toHaveBeenCalledWith('/privacy');

    fireEvent.click(
      screen.getByLabelText('Open Terms of Service layer (IP & SLA Terms)'),
    );
    expect(mockPush).toHaveBeenCalledWith('/terms');

    fireEvent.click(
      screen.getByLabelText('Open Release Changelog layer (v0.1.8 Live)'),
    );
    expect(mockPush).toHaveBeenCalledWith('/changelog');
  });

  it('should display the restored action buttons below the neural brain based on authentication state', () => {
    const { rerender } = render(
      <NeuralLogoHero isAuthenticated={false} onTriggerTour={jest.fn()} />,
    );

    const startTrialBtn = screen.getByRole('button', {
      name: /Start 14-Day Pro Trial/i,
    });
    fireEvent.click(startTrialBtn);
    expect(mockPush).toHaveBeenCalledWith('/signup?callbackURL=/workspace');

    rerender(
      <NeuralLogoHero isAuthenticated={true} onTriggerTour={jest.fn()} />,
    );

    const enterWorkspaceBtn = screen.getByRole('button', {
      name: /Enter Workspace/i,
    });
    fireEvent.click(enterWorkspaceBtn);
    expect(mockPush).toHaveBeenCalledWith('/workspace');
  });

  it('should toggle spinal signal animations when Pause Signals is clicked', () => {
    render(
      <NeuralLogoHero isAuthenticated={false} onTriggerTour={jest.fn()} />,
    );

    const toggleButton = screen.getByRole('button', { name: /Pause Signals/i });
    expect(toggleButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggleButton);

    expect(
      screen.getByRole('button', { name: /Resume Signals/i }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('should travel into full-screen layers across interactive nodes and return via Escape', async () => {
    const onTriggerTour = jest.fn();
    render(
      <NeuralLogoHero isAuthenticated={false} onTriggerTour={onTriggerTour} />,
    );

    const tourNodeButton = screen.getByLabelText(
      'Open Product Tour layer (48s Launch Film)',
    );
    fireEvent.click(tourNodeButton);

    expect(onTriggerTour).toHaveBeenCalledTimes(1);
    expect(
      screen.getByLabelText('Product Tour Full-Screen Layer'),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /39s MCP Agent Demo/i }),
    );
    expect(
      screen.getByText('logyxcode-51-tool-mcp-demo.mp4'),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Interactive Workspace Preview/i }),
    );
    expect(
      screen.getByText('logyxcode-app-preview.png'),
    ).toBeInTheDocument();

    const layerNodes = PRIMARY_NEURAL_NODES.filter((n) => !n.directHref);
    for (const node of layerNodes) {
      const hopButtons = screen.getAllByText(node.shortLabel);
      fireEvent.click(hopButtons[0]!);
      expect(
        screen.getByLabelText(`${node.label} Full-Screen Layer`),
      ).toBeInTheDocument();
    }

    fireEvent.click(screen.getAllByText('MCP Server')[0]!);
    expect(
      screen.getByLabelText('51-Tool MCP Server Full-Screen Layer'),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Interactive Terminal Setup/i }),
    );
    expect(
      screen.getByRole('button', { name: /39s MCP Agent Demo/i }),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() => {
      expect(
        screen.queryByLabelText('51-Tool MCP Server Full-Screen Layer'),
      ).not.toBeInTheDocument();
    });
  }, 15000);
});
