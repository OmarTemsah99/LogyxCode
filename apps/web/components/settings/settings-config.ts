import {
  BookOpen,
  Building2,
  CreditCard,
  Download,
  HardDrive,
  KeyRound,
  Keyboard,
  Palette,
  Puzzle,
  Server,
  User,
  type LucideIcon,
} from 'lucide-react';
import type { SettingsSectionId } from '@/store/useUIStore';

export interface SettingsNavItem {
  readonly id: SettingsSectionId;
  readonly label: string;
  readonly description: string;
  readonly icon: LucideIcon;
  readonly keywords: readonly string[];
  readonly desktopOnly?: boolean;
}

export interface SettingsNavGroup {
  readonly id: string;
  readonly label: string;
  readonly items: readonly SettingsNavItem[];
}

export const SETTINGS_NAV_GROUPS: readonly SettingsNavGroup[] = [
  {
    id: 'user',
    label: 'User Settings',
    items: [
      {
        id: 'account',
        label: 'Account',
        description: 'Manage your profile, avatar, email, and session.',
        icon: User,
        keywords: ['profile', 'name', 'avatar', 'mascot', 'email', 'sign out'],
      },
      {
        id: 'appearance',
        label: 'Appearance',
        description: 'Customize theme, accent colors, and typography.',
        icon: Palette,
        keywords: [
          'theme',
          'light',
          'dark',
          'system',
          'color',
          'accent',
          'typography',
          'font',
        ],
      },
      {
        id: 'shortcuts',
        label: 'Shortcuts',
        description: 'Reference keyboard shortcuts for navigation and editing.',
        icon: Keyboard,
        keywords: ['hotkeys', 'keybindings', 'cmd', 'ctrl', 'keyboard'],
      },
      {
        id: 'api-keys',
        label: 'API Keys',
        description: 'Create and revoke MCP server access keys.',
        icon: KeyRound,
        keywords: [
          'mcp',
          'local mcp',
          'token',
          'lyx_live',
          'lyx_local',
          'claude',
          'cursor',
          'antigravity',
          '47321',
          'secret',
        ],
      },
    ],
  },
  {
    id: 'storage-sync',
    label: 'Storage & Sync',
    items: [
      {
        id: 'storage',
        label: 'Storage & Location',
        description: 'Configure where notes, attachments, and vault mirrors live.',
        icon: HardDrive,
        keywords: [
          'folder',
          'directory',
          'disk',
          'sqlite',
          'vault',
          'markdown',
          'path',
          'local',
          'backup',
        ],
      },
      {
        id: 'sync',
        label: 'Server & Sync',
        description:
          'Connect to LogyxCode Cloud, a self-hosted server, or a local network (LAN) host.',
        icon: Server,
        desktopOnly: true,
        keywords: [
          'server',
          'lan',
          'local network',
          'self-hosted',
          'host',
          'cloud',
          'sync',
          'postgres',
          'sign in',
          'link',
          'outbox',
          'keystore',
          'bearer',
          'auto sync',
        ],
      },
    ],
  },
  {
    id: 'extensions',
    label: 'Extensions',
    items: [
      {
        id: 'plugins',
        label: 'Plugins & Marketplace',
        description:
          'Browse, review permissions, install, and manage LogyxCode plugins.',
        icon: Puzzle,
        keywords: [
          'plugin',
          'plugins',
          'extension',
          'extensions',
          'marketplace',
          'addon',
          'sdk',
          'permissions',
          'capabilities',
          'standup',
        ],
      },
    ],
  },
  {
    id: 'workspace-billing',
    label: 'Workspace & Billing',
    items: [
      {
        id: 'workspace',
        label: 'Workspace',
        description: 'Rename your workspace and manage team membership.',
        icon: Building2,
        keywords: ['organization', 'team', 'members', 'roles', 'invite'],
      },
      {
        id: 'plan',
        label: 'Plan & Subscription',
        description: 'Inspect plan details, allowances, and optional cloud plans.',
        icon: CreditCard,
        keywords: [
          'billing',
          'subscription',
          'trial',
          'quota',
          'pricing',
          'upgrade',
          'local unlimited',
          'free forever',
        ],
      },
    ],
  },
  {
    id: 'resources',
    label: 'Resources',
    items: [
      {
        id: 'updates',
        label: 'Updates & About',
        description:
          'Check for signed desktop updates, inspect release notes, and view app version.',
        icon: Download,
        desktopOnly: true,
        keywords: [
          'update',
          'updates',
          'version',
          'upgrade',
          'release',
          'changelog',
          'about',
          'desktop',
          'install',
        ],
      },
      {
        id: 'docs',
        label: 'Documentation & Guides',
        description:
          'Open official web guides for Desktop, MCP, plugins, and sync.',
        icon: BookOpen,
        desktopOnly: true,
        keywords: [
          'docs',
          'documentation',
          'guides',
          'help',
          'mcp',
          'plugins',
          'sdk',
          'desktop',
        ],
      },
    ],
  },
];

export function getSettingsNavGroups(
  isDesktop: boolean,
): SettingsNavGroup[] {
  return SETTINGS_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .filter((item) => isDesktop || !item.desktopOnly)
      .map((item) =>
        isDesktop && item.id === 'api-keys'
          ? {
              ...item,
              label: 'MCP & API Keys',
              description:
                'Configure the built-in Local MCP server and manage API keys.',
            }
          : item,
      ),
  })).filter((group) => group.items.length > 0);
}

export function filterSettingsNavGroups(
  groups: readonly SettingsNavGroup[],
  rawQuery: string,
): SettingsNavGroup[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return groups.map((group) => ({ ...group, items: [...group.items] }));
  }

  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.label.toLowerCase().includes(query)) return true;
        if (item.description.toLowerCase().includes(query)) return true;
        return item.keywords.some((kw) => kw.includes(query));
      }),
    }))
    .filter((group) => group.items.length > 0);
}

export function resolveActiveSettingsItem(
  groups: readonly SettingsNavGroup[],
  requestedSection: SettingsSectionId,
): SettingsNavItem {
  const allItems = groups.flatMap((group) => group.items);
  const exact = allItems.find((item) => item.id === requestedSection);
  if (exact) {
    return exact;
  }
  const fallback = allItems.find((item) => item.id === 'account') ?? allItems[0];
  return fallback!;
}
