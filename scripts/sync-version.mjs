import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const CHANGELOG_PATH = path.join(REPO_ROOT, 'CHANGELOG.md');
const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

const JSON_MANIFESTS = [
  'package.json',
  'apps/web/package.json',
  'apps/desktop/package.json',
  'apps/api/package.json',
  'apps/mcp/package.json',
  'apps/desktop/src-tauri/tauri.conf.json',
];

const CARGO_TOML_PATH = 'apps/desktop/src-tauri/Cargo.toml';

function readJsonVersion(relPath) {
  const fullPath = path.join(REPO_ROOT, relPath);
  const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  return String(parsed.version ?? '');
}

function writeJsonVersion(relPath, nextVersion) {
  const fullPath = path.join(REPO_ROOT, relPath);
  const raw = fs.readFileSync(fullPath, 'utf8');
  const updated = raw.replace(
    /("version"\s*:\s*")[^"]*(")/,
    `$1${nextVersion}$2`,
  );
  if (updated === raw && readJsonVersion(relPath) !== nextVersion) {
    throw new Error(`Could not locate top-level "version" field in ${relPath}`);
  }
  fs.writeFileSync(fullPath, updated, 'utf8');
}

function readCargoVersion() {
  const fullPath = path.join(REPO_ROOT, CARGO_TOML_PATH);
  const raw = fs.readFileSync(fullPath, 'utf8');
  const match = raw.match(/(\[package\][\s\S]*?\nversion\s*=\s*")([^"]*)(")/);
  if (!match) {
    throw new Error(`Could not read [package].version in ${CARGO_TOML_PATH}`);
  }
  return match[2];
}

function writeCargoVersion(nextVersion) {
  const fullPath = path.join(REPO_ROOT, CARGO_TOML_PATH);
  const raw = fs.readFileSync(fullPath, 'utf8');
  const updated = raw.replace(
    /(\[package\][\s\S]*?\nversion\s*=\s*")[^"]*(")/,
    `$1${nextVersion}$2`,
  );
  if (updated === raw && readCargoVersion() !== nextVersion) {
    throw new Error(`Could not update [package].version in ${CARGO_TOML_PATH}`);
  }
  fs.writeFileSync(fullPath, updated, 'utf8');
}

function collectVersions() {
  const entries = JSON_MANIFESTS.map((relPath) => ({
    file: relPath,
    version: readJsonVersion(relPath),
  }));
  entries.push({ file: CARGO_TOML_PATH, version: readCargoVersion() });
  return entries;
}

function runCheck() {
  const entries = collectVersions();
  const desktopVersion = entries.find(
    (entry) => entry.file === 'apps/desktop/package.json',
  )?.version;
  const mismatched = entries.filter((entry) => entry.version !== desktopVersion);

  if (mismatched.length > 0) {
    console.error('Version mismatch detected across LogyxCode manifests:');
    for (const entry of entries) {
      const marker = entry.version === desktopVersion ? 'OK  ' : 'DIFF';
      console.error(`  [${marker}] ${entry.file}: ${entry.version}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(`All ${entries.length} manifests are synced at v${desktopVersion}`);
}

function promoteChangelog(nextVersion) {
  if (!fs.existsSync(CHANGELOG_PATH)) {
    throw new Error('CHANGELOG.md not found at repository root.');
  }
  const raw = fs.readFileSync(CHANGELOG_PATH, 'utf8');
  const unreleasedMatch = raw.match(/^## \[Unreleased\]\s*\n([\s\S]*?)(?=^## \[|\s*$)/m);
  if (!unreleasedMatch) {
    throw new Error('Could not find "## [Unreleased]" section in CHANGELOG.md.');
  }
  if (new RegExp(`^## \\[${nextVersion.replace(/\./g, '\\.')}\\]`, 'm').test(raw)) {
    throw new Error(`CHANGELOG.md already contains version [${nextVersion}].`);
  }
  const body = unreleasedMatch[1].trim();
  if (!body) {
    throw new Error('Cannot promote empty "## [Unreleased]" section in CHANGELOG.md.');
  }
  const today = new Date().toISOString().slice(0, 10);
  const replacement = `## [Unreleased]\n\n## [${nextVersion}] - ${today}\n\n${body}\n\n`;
  const updated =
    raw.slice(0, unreleasedMatch.index) +
    replacement +
    raw.slice(unreleasedMatch.index + unreleasedMatch[0].length);
  fs.writeFileSync(CHANGELOG_PATH, updated, 'utf8');
  console.log(`Promoted CHANGELOG.md [Unreleased] -> [${nextVersion}] - ${today}`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--check')) {
    runCheck();
    return;
  }

  const promote = args.includes('--promote');
  const nextVersion = args.find((arg) => !arg.startsWith('--'));
  if (!nextVersion || !SEMVER_PATTERN.test(nextVersion)) {
    console.error('Usage: node scripts/sync-version.mjs <X.Y.Z> [--promote] | --check');
    process.exitCode = 1;
    return;
  }

  if (promote) {
    promoteChangelog(nextVersion);
  }
  for (const relPath of JSON_MANIFESTS) {
    writeJsonVersion(relPath, nextVersion);
  }
  writeCargoVersion(nextVersion);

  console.log(`Synced all ${JSON_MANIFESTS.length + 1} manifests to v${nextVersion}.`);
  console.log('Run "cd apps/desktop && pnpm rust:check" to update apps/desktop/src-tauri/Cargo.lock.');
}

main();
