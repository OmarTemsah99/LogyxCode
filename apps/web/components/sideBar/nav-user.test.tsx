/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { useQuery } from '@apollo/client/react';
import { NavUser } from './nav-user';

jest.mock('@apollo/client/react', () => ({
  useQuery: jest.fn(),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('../mascot/AvatarPickerDialog', () => ({
  AvatarPickerDialog: () => null,
}));

jest.mock('../auth/verification-notice', () => ({
  VerificationNotice: () => null,
}));

jest.mock('../workspace-context', () => ({
  useWorkspace: () => ({ workspaceId: 'ws_1' }),
}));

jest.mock('../../hooks/use-platform', () => ({
  usePlatformShortcuts: () => ({
    modKey: '⌘',
    formatShortcut: (keys: string[]) => keys.join(''),
  }),
}));

jest.mock('../../lib/auth-client', () => ({
  signOut: jest.fn(),
  useSession: () => ({
    data: {
      user: {
        id: 'u_1',
        name: 'Local Owner',
        email: 'local@logyxcode.desktop',
        emailVerified: true,
        image: null,
      },
    },
  }),
}));

let mockIsTauri = true;

jest.mock('../../lib/desktop-runtime', () => ({
  isTauriRuntime: () => mockIsTauri,
}));

jest.mock('../ui/sidebar', () => ({
  SidebarMenu: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  SidebarMenuItem: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  SidebarMenuButton: ({ children }: { children: React.ReactNode }) => (
    <button type="button">{children}</button>
  ),
  useSidebar: () => ({ isMobile: false }),
}));

jest.mock('../ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DropdownMenuGroup: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DropdownMenuItem: ({
    children,
    onClick,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
  }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
  DropdownMenuLabel: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuShortcut: ({ children }: { children: React.ReactNode }) => (
    <span>{children}</span>
  ),
}));

jest.mock('../ui/tooltip', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TooltipTrigger: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TooltipContent: () => null,
}));

const mockedUseQuery = useQuery as jest.MockedFunction<typeof useQuery>;

describe('NavUser', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauri = true;
  });

  it('omits plan badge, dropdown banner, and Home Page on Desktop even when plan query returns a trial', () => {
    mockedUseQuery.mockReturnValue({
      data: {
        workspacePlanStatus: {
          workspaceId: 'ws_1',
          tier: 'PRO',
          isTrialActive: true,
          trialDaysRemaining: 14,
          isFounderUnlimited: false,
        },
      },
    } as unknown as ReturnType<typeof useQuery>);

    render(
      <NavUser
        user={{
          name: 'Local Owner',
          email: 'local@logyxcode.desktop',
          avatar: '',
        }}
      />,
    );

    expect(screen.queryByTestId('nav-user-plan-badge')).toBeNull();
    expect(screen.queryByText(/Trial/i)).toBeNull();
    expect(screen.queryByText(/Local Unlimited/i)).toBeNull();
    expect(screen.queryByText('Home Page')).toBeNull();
  });

  it('renders Home Page link on Web alongside plan badge', () => {
    mockIsTauri = false;
    mockedUseQuery.mockReturnValue({
      data: {
        workspacePlanStatus: {
          workspaceId: 'ws_1',
          tier: 'PRO',
          isTrialActive: true,
          trialDaysRemaining: 7,
          isFounderUnlimited: false,
        },
      },
    } as unknown as ReturnType<typeof useQuery>);

    render(
      <NavUser
        user={{
          name: 'Cloud Dev',
          email: 'dev@logyxcode.dev',
          avatar: '',
        }}
      />,
    );

    expect(screen.getByText('Home Page')).toBeTruthy();
    expect(screen.getByTestId('nav-user-plan-badge').textContent).toContain(
      'Trial · 7d',
    );
    expect(screen.getByText('Pro Trial · 7d left')).toBeTruthy();
  });
});
