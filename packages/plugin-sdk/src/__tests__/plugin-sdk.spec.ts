import { describe, expect, it } from '@jest/globals';
import {
  ALL_PLUGIN_CAPABILITIES,
  PLUGIN_CAPABILITY_METADATA,
  PLUGIN_UI_SLOTS,
  assertManifestMatchesPlugin,
  computeSha256Hex,
  createPluginRuntimeSdk,
  defineLogyxPlugin,
  evaluatePluginTrust,
  extractPluginUiView,
  findSafetyAdvisory,
  getCapabilityMetadata,
  isPluginUiView,
  isReservedPluginId,
  matchesAdvisoryVersion,
  parsePluginManifest,
  pluginSafetyAdvisorySchema,
  pluginUiContributionSchema,
  resolveDynamicPluginExport,
  summarizeCapabilityRisk,
  type MarketplacePluginEntry,
  type PluginSafetyAdvisory,
} from '../index.js';

const VALID_MANIFEST = {
  id: 'community.daily-standup',
  name: 'Daily Standup Generator',
  version: '1.0.0',
  description: 'Builds daily standup summaries from Kanban tickets.',
  author: 'LogyxCode Community',
  category: 'productivity',
  homepage: 'https://logyxcode.dev/plugins/daily-standup',
  permissions: [
    'persistence:documents',
    'persistence:kanban',
    'storage',
    'storage',
  ],
  entry: './entry.js',
  commands: [
    {
      name: 'standup.generate',
      label: 'Generate Standup',
      description: 'Generate a standup summary.',
      kind: 'command',
      fields: [{ key: 'projectId', label: 'Project', type: 'projectId', required: true }],
    },
  ],
};

describe('@logyx/plugin-sdk', () => {
  it('defines risk metadata for every PluginCapability', () => {
    for (const cap of ALL_PLUGIN_CAPABILITIES) {
      expect(PLUGIN_CAPABILITY_METADATA[cap]?.id).toBe(cap);
      expect(getCapabilityMetadata(cap).label.length).toBeGreaterThan(0);
    }

    expect(summarizeCapabilityRisk(['storage', 'docFormat'])).toEqual({
      highestRisk: 'low',
      counts: { low: 2, medium: 0, high: 0 },
    });
    expect(summarizeCapabilityRisk(['storage', 'hooks'])).toEqual({
      highestRisk: 'medium',
      counts: { low: 1, medium: 1, high: 0 },
    });
    expect(summarizeCapabilityRisk(['storage', 'crypto', 'hooks'])).toEqual({
      highestRisk: 'high',
      counts: { low: 1, medium: 1, high: 1 },
    });
  });

  it('validates manifests, deduplicates permissions, and blocks reserved or traversal values', () => {
    const parsed = parsePluginManifest(VALID_MANIFEST);
    expect(parsed.permissions).toEqual([
      'persistence:documents',
      'persistence:kanban',
      'storage',
    ]);
    expect(isReservedPluginId('core.documents')).toBe(true);
    expect(isReservedPluginId('logyx.core.sync')).toBe(true);
    expect(isReservedPluginId('community.notes')).toBe(false);

    expect(() =>
      parsePluginManifest({ ...VALID_MANIFEST, id: 'core.evil' }),
    ).toThrow();
    expect(() =>
      parsePluginManifest({ ...VALID_MANIFEST, id: 'community..evil' }),
    ).toThrow();
    expect(() =>
      parsePluginManifest({ ...VALID_MANIFEST, entry: '../escape.js' }),
    ).toThrow();
    expect(() =>
      parsePluginManifest({ ...VALID_MANIFEST, entry: '/abs/entry.js' }),
    ).toThrow();
    expect(() =>
      parsePluginManifest({ ...VALID_MANIFEST, homepage: 'http://insecure.example' }),
    ).toThrow();
    expect(() =>
      parsePluginManifest({ ...VALID_MANIFEST, version: 'not-semver' }),
    ).toThrow();

    const legacy = parsePluginManifest({
      ...VALID_MANIFEST,
      homepage: null,
      commands: null,
      queries: null,
      uiContributions: null,
    });
    expect(legacy.homepage).toBeUndefined();
    expect(legacy.commands).toBeUndefined();
    expect(legacy.queries).toBeUndefined();
    expect(legacy.uiContributions).toBeUndefined();
  });

  it('resolves default factory, named factory, and static plugin exports', () => {
    const sdk = createPluginRuntimeSdk();
    const base = {
      id: 'community.daily-standup',
      name: 'Daily Standup Generator',
      version: '1.0.0',
      permissions: ['storage'] as const,
      setup: () => undefined,
    };

    expect(
      resolveDynamicPluginExport({ default: (s: typeof sdk) => s.defineLogyxPlugin(base) }, sdk).id,
    ).toBe(base.id);
    expect(
      resolveDynamicPluginExport({ createPlugin: () => base }, sdk).id,
    ).toBe(base.id);
    expect(resolveDynamicPluginExport({ default: base }, sdk).id).toBe(base.id);
    expect(() => resolveDynamicPluginExport({}, sdk)).toThrow();
    expect(() =>
      defineLogyxPlugin({ ...base, id: '' }),
    ).toThrow();
  });

  it('blocks plugin id/version mismatches and undeclared or unapproved capabilities', () => {
    const manifest = parsePluginManifest(VALID_MANIFEST);
    const matching = defineLogyxPlugin({
      id: manifest.id,
      name: manifest.name,
      version: manifest.version,
      permissions: ['storage', 'persistence:kanban'],
      setup: () => undefined,
    });

    expect(() =>
      assertManifestMatchesPlugin(manifest, matching, manifest.permissions),
    ).not.toThrow();

    expect(() =>
      assertManifestMatchesPlugin(manifest, { ...matching, id: 'other.id' }),
    ).toThrow(/id mismatch/i);
    expect(() =>
      assertManifestMatchesPlugin(manifest, { ...matching, version: '2.0.0' }),
    ).toThrow(/version mismatch/i);
    expect(() =>
      assertManifestMatchesPlugin(manifest, {
        ...matching,
        permissions: ['storage', 'crypto'],
      }),
    ).toThrow(/undeclared capability/i);
    expect(() =>
      assertManifestMatchesPlugin(manifest, matching, ['storage']),
    ).toThrow(/approval required/i);
  });

  it('validates UI slot contributions and extracts plugin UI views', () => {
    expect(PLUGIN_UI_SLOTS).toEqual([
      'kanban-header',
      'workspace-header',
      'document-toolbar',
      'command-palette',
    ]);

    const manifest = parsePluginManifest({
      ...VALID_MANIFEST,
      uiContributions: [
        {
          id: 'standup-btn',
          slot: 'kanban-header',
          label: 'Daily Standup',
          tooltip: 'Preview standup report',
          icon: 'clipboard-list',
          actionKind: 'query',
          actionName: 'standup.preview',
          requiresProject: true,
        },
      ],
    });
    expect(manifest.uiContributions).toHaveLength(1);
    expect(() =>
      pluginUiContributionSchema.parse({
        id: 'bad-slot',
        slot: 'unknown-slot',
        label: 'Oops',
        actionKind: 'query',
        actionName: 'foo.bar',
      }),
    ).toThrow();

    const view = {
      kind: 'logyx.ui.view.v1' as const,
      title: 'Standup Digest',
      subtitle: '2026-12-26',
      metrics: [{ label: 'Completed', value: 3, tone: 'success' as const }],
      markdown: '# Done',
      items: [{ id: 't_1', title: 'Ship SDK', badge: 'HIGH' }],
      actions: [
        {
          id: 'save',
          label: 'Save',
          actionKind: 'command' as const,
          actionName: 'standup.generate',
          input: { createDocument: true },
          variant: 'solid' as const,
          requiresProject: true,
        },
      ],
      openDocumentId: 'doc_1',
    };
    expect(isPluginUiView(view)).toBe(true);
    expect(extractPluginUiView(view)).toEqual(view);
    expect(extractPluginUiView({ ok: true, uiView: view })).toEqual(view);
    expect(isPluginUiView({ kind: 'wrong.kind', title: 'Nope' })).toBe(false);
    expect(extractPluginUiView({ ok: true })).toBeNull();
    expect(extractPluginUiView(null)).toBeNull();
  });

  it('computes pure-TS SHA-256 hashes matching NIST test vectors', () => {
    expect(computeSha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(computeSha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(
      computeSha256Hex(
        'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      ),
    ).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
    expect(computeSha256Hex('Daily Standup — UTF-8 ✓')).toMatch(
      /^[a-f0-9]{64}$/,
    );

    const samples = [
      '',
      'abc',
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      'café — Daily Standup ✓ 🚀',
      'lone-high-\ud800-and-low-\udc00',
    ];
    const expected = samples.map((sample) => computeSha256Hex(sample));
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      'TextEncoder',
    );
    Object.defineProperty(globalThis, 'TextEncoder', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      samples.forEach((sample, index) => {
        expect(computeSha256Hex(sample)).toBe(expected[index]);
      });
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(globalThis, 'TextEncoder', originalDescriptor);
      } else {
        delete (globalThis as { TextEncoder?: unknown }).TextEncoder;
      }
    }
  });

  it('evaluates plugin trust across verified, tampered, unverified, and unsafe states', () => {
    const manifest = parsePluginManifest(VALID_MANIFEST);
    const bundleSource = 'export default function createPlugin() {}';
    const verifiedSha = computeSha256Hex(bundleSource);
    const verifiedEntry: MarketplacePluginEntry = {
      manifest,
      tagline: 'Test plugin',
      highlights: ['Fast'],
      verified: true,
      verification: {
        status: 'verified',
        reviewedBy: 'LogyxCode Security Team',
        reviewedAt: '2026-12-26',
        sha256: verifiedSha,
      },
      bundleSource,
    };
    const advisory: PluginSafetyAdvisory = pluginSafetyAdvisorySchema.parse({
      advisoryId: 'LYX-ADV-999',
      pluginId: manifest.id,
      affectedVersions: ['1.0.0'],
      severity: 'critical',
      reason: 'Malicious exfiltration detected.',
      publishedAt: '2026-12-26',
    });

    expect(matchesAdvisoryVersion('1.0.0', ['*'])).toBe(true);
    expect(matchesAdvisoryVersion('1.0.0', ['1.0.0', '1.0.1'])).toBe(true);
    expect(matchesAdvisoryVersion('2.0.0', ['1.0.0'])).toBe(false);
    expect(findSafetyAdvisory(manifest.id, '1.0.0', [advisory])).toEqual(
      advisory,
    );
    expect(findSafetyAdvisory(manifest.id, '2.0.0', [advisory])).toBeNull();

    expect(
      evaluatePluginTrust({
        pluginId: manifest.id,
        version: '1.0.0',
        entryCode: bundleSource,
        catalogEntry: verifiedEntry,
      }),
    ).toEqual({
      status: 'verified',
      verifiedBy: 'LogyxCode Security Team',
      verifiedAt: '2026-12-26',
      bundleSha256: verifiedSha,
      integrityValid: true,
      advisory: null,
      reason: null,
    });

    const withoutExplicitHash: MarketplacePluginEntry = {
      ...verifiedEntry,
      verification: {
        status: 'verified',
        reviewedBy: 'LogyxCode Security Team',
        reviewedAt: '2026-12-26',
      },
    };
    expect(
      evaluatePluginTrust({
        pluginId: manifest.id,
        version: '1.0.0',
        entryCode: bundleSource,
        catalogEntry: withoutExplicitHash,
      }).status,
    ).toBe('verified');

    const outdated = evaluatePluginTrust({
      pluginId: manifest.id,
      version: '0.9.0',
      entryCode: `${bundleSource}\n// older release`,
      catalogEntry: verifiedEntry,
    });
    expect(outdated).toEqual({
      status: 'unverified',
      verifiedBy: 'LogyxCode Security Team',
      verifiedAt: '2026-12-26',
      bundleSha256: computeSha256Hex(`${bundleSource}\n// older release`),
      integrityValid: true,
      advisory: null,
      reason:
        'Installed version v0.9.0 is older than the latest verified release v1.0.0. Update to verify.',
    });

    const tampered = evaluatePluginTrust({
      pluginId: manifest.id,
      version: '1.0.0',
      entryCode: `${bundleSource}\n// tampered`,
      catalogEntry: verifiedEntry,
    });
    expect(tampered.status).toBe('unverified');
    expect(tampered.integrityValid).toBe(false);
    expect(tampered.reason).toMatch(/SHA-256/i);

    const unverified = evaluatePluginTrust({
      pluginId: 'community.unknown',
      version: '0.1.0',
      entryCode: bundleSource,
      catalogEntry: null,
    });
    expect(unverified.status).toBe('unverified');
    expect(unverified.integrityValid).toBe(true);
    expect(unverified.advisory).toBeNull();

    const unsafe = evaluatePluginTrust({
      pluginId: manifest.id,
      version: '1.0.0',
      entryCode: bundleSource,
      catalogEntry: verifiedEntry,
      advisories: [advisory],
    });
    expect(unsafe).toEqual({
      status: 'unsafe',
      verifiedBy: null,
      verifiedAt: null,
      bundleSha256: verifiedSha,
      integrityValid: false,
      advisory,
      reason: 'Malicious exfiltration detected.',
    });
  });
});
