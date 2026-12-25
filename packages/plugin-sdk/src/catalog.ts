import type { PluginManifest } from './manifest.js';
import type { PluginVerificationMeta } from './trust.js';

export interface MarketplacePluginEntry {
  readonly manifest: PluginManifest;
  readonly tagline: string;
  readonly highlights: readonly string[];
  readonly verified: boolean;
  readonly verification: PluginVerificationMeta;
  readonly bundleSource: string;
}
