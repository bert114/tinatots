import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(currentDir, '..');

const REQUIRED_KB_FILES = [
  'knowledge-base/INDEX.md',
  'knowledge-base/AI-BOOTSTRAP.md',
  'knowledge-base/01-project-overview.md',
  'knowledge-base/02-tech-stack-and-anti-patterns.md',
  'knowledge-base/03-architecture-and-file-map.md',
  'knowledge-base/04-api-and-shared-contracts.md',
  'knowledge-base/05-database-and-storage.md',
  'knowledge-base/06-design-system-and-ui.md',
  'knowledge-base/07-conventions-gotchas-testing.md',
  'knowledge-base/08-current-state-and-roadmap.md',
  'knowledge-base/decisions/ADR-LOG.md',
];

const AI_ROUTER_FILES = [
  'AGENTS.md',
  'CLAUDE.md',
  'GEMINI.md',
  '.cursor/rules/photostudio.mdc',
  '.github/copilot-instructions.md',
];

const SYNCED_ACTIVE_DOCS = [
  ...REQUIRED_KB_FILES,
  ...AI_ROUTER_FILES,
  'MEMORY.md',
  'apps/client/PRODUCT.md',
];

const MAX_ROUTER_LINES = 120;

const BANNED_PATTERNS = [
  { label: 'react-konva', regex: /\breact-konva\b/i },
  { label: 'konva', regex: /\bkonva\b/i },
  { label: 'zustand', regex: /\bzustand\b/i },
  { label: 'shadcn/ui', regex: /shadcn\/ui/i },
  { label: '@jsquash', regex: /@jsquash/i },
  { label: 'compress.worker.js', regex: /compress\.worker\.js/i },
  { label: 'R2_SECRET_ACCESS_KEY', regex: /\bR2_SECRET_ACCESS_KEY\b/ },
  { label: 'photostudio-server.onrender.com', regex: /photostudio-server\.onrender\.com/i },
  { label: 'keepMetadata(false)', regex: /keepMetadata\(\s*false\s*\)/i },
  { label: 'apps/server/src/routes/index.js', regex: /apps\/server\/src\/routes\/index\.js/i },
  { label: 'Prisma ORM', regex: /\bprisma\b/i },
];

const BUILD_OR_EPHEMERAL_PATHS = new Set([
  'apps/client/dist',
  'apps/client/dev-dist',
  '.env',
]);

function toAbs(relPath) {
  return path.resolve(ROOT_DIR, relPath);
}

function readText(relPath) {
  return fs.readFileSync(toAbs(relPath), 'utf8');
}

function readJson(relPath) {
  return JSON.parse(readText(relPath));
}

function stripTaggedBlocks(content, tagName) {
  const regex = new RegExp(
    `<!--\\s*kb:${tagName}:start\\s*-->[\\s\\S]*?<!--\\s*kb:${tagName}:end\\s*-->`,
    'g'
  );
  return content.replace(regex, (match) => match.replace(/[^\n]/g, ' '));
}

function extractTaggedSection(content, tagName) {
  const regex = new RegExp(
    `<!--\\s*kb:${tagName}:start\\s*-->([\\s\\S]*?)<!--\\s*kb:${tagName}:end\\s*-->`
  );
  const match = content.match(regex);
  return match ? match[1] : null;
}

function checkRequiredFilesAndRouters(errors) {
  for (const relPath of [...REQUIRED_KB_FILES, ...AI_ROUTER_FILES]) {
    if (!fs.existsSync(toAbs(relPath))) {
      errors.push(`[Structure] Missing required file: ${relPath}`);
    }
  }

  for (const routerPath of AI_ROUTER_FILES) {
    if (!fs.existsSync(toAbs(routerPath))) {
      continue;
    }
    const text = readText(routerPath);
    const lineCount = text.split(/\r?\n/).length;
    if (!text.includes('knowledge-base/INDEX.md')) {
      errors.push(`[Router] ${routerPath} must reference knowledge-base/INDEX.md`);
    }
    if (lineCount > MAX_ROUTER_LINES) {
      errors.push(
        `[Router] ${routerPath} has ${lineCount} lines (max ${MAX_ROUTER_LINES} to prevent prompt bloat)`
      );
    }
  }
}

function isDynamicOrIgnoredPath(rawPath) {
  if (!rawPath) return true;
  if (BUILD_OR_EPHEMERAL_PATHS.has(rawPath)) return true;
  if (/[*{}<>:]/.test(rawPath)) return true;
  if (rawPath.includes('..') && !rawPath.startsWith('../')) return true;
  return false;
}

function checkFilePathIntegrity(errors) {
  const explicitRepoPathRegex =
    /`((?:apps|packages|knowledge-base|scripts|docs|\.github|\.cursor)\/[A-Za-z0-9._/-]+)`/g;
  const markdownLinkRegex = /\[[^\]]+\]\(([^)]+)\)/g;

  for (const relPath of SYNCED_ACTIVE_DOCS) {
    if (!fs.existsSync(toAbs(relPath))) {
      continue;
    }
    const raw = readText(relPath);
    const cleaned = stripTaggedBlocks(
      stripTaggedBlocks(raw, 'allow-banned-terms'),
      'allow-planned-paths'
    );
    const dirOfFile = path.dirname(toAbs(relPath));

    for (const match of cleaned.matchAll(markdownLinkRegex)) {
      const href = match[1].trim();
      if (
        !href ||
        href.startsWith('http://') ||
        href.startsWith('https://') ||
        href.startsWith('mailto:') ||
        href.startsWith('#')
      ) {
        continue;
      }
      const targetNoAnchor = href.split('#')[0].replace(/\/+$/, '');
      if (!targetNoAnchor || isDynamicOrIgnoredPath(targetNoAnchor)) {
        continue;
      }
      const resolved = path.resolve(dirOfFile, targetNoAnchor);
      if (!fs.existsSync(resolved)) {
        errors.push(`[Broken Link] ${relPath} -> "${href}" does not exist on disk`);
      }
    }

    for (const match of cleaned.matchAll(explicitRepoPathRegex)) {
      const candidate = match[1].replace(/\/+$/, '');
      if (isDynamicOrIgnoredPath(candidate)) {
        continue;
      }
      if (!fs.existsSync(toAbs(candidate))) {
        errors.push(`[Broken Path] ${relPath} references missing repo path \`${candidate}\``);
      }
    }
  }
}

function checkPackageParity(errors) {
  const stackDocPath = 'knowledge-base/02-tech-stack-and-anti-patterns.md';
  if (!fs.existsSync(toAbs(stackDocPath))) {
    return;
  }
  const section = extractTaggedSection(readText(stackDocPath), 'installed-packages');
  if (!section) {
    errors.push(
      `[Packages] ${stackDocPath} is missing <!-- kb:installed-packages:start/end --> markers`
    );
    return;
  }

  const workspaces = [
    { key: 'packages/shared', pkgFile: 'packages/shared/package.json' },
    { key: 'apps/server', pkgFile: 'apps/server/package.json' },
    { key: 'apps/client', pkgFile: 'apps/client/package.json' },
  ];

  const documentedByWorkspace = new Map(workspaces.map((ws) => [ws.key, new Set()]));
  let currentWs = null;

  for (const line of section.split(/\r?\n/)) {
    const headingMatch = line.match(/^###\s+`([^`]+)`/);
    if (headingMatch) {
      currentWs = documentedByWorkspace.has(headingMatch[1]) ? headingMatch[1] : null;
      continue;
    }
    if (!currentWs) {
      continue;
    }
    const rowMatch = line.match(/^\|\s*`([^`]+)`\s*\|/);
    if (rowMatch) {
      documentedByWorkspace.get(currentWs).add(rowMatch[1]);
    }
  }

  for (const ws of workspaces) {
    const pkg = readJson(ws.pkgFile);
    const actualDeps = new Set(Object.keys(pkg.dependencies ?? {}));
    const docDeps = documentedByWorkspace.get(ws.key);

    for (const dep of actualDeps) {
      if (!docDeps.has(dep)) {
        errors.push(
          `[Packages] Dependency "${dep}" in ${ws.pkgFile} is missing from ${stackDocPath}`
        );
      }
    }
    for (const dep of docDeps) {
      if (!actualDeps.has(dep)) {
        errors.push(
          `[Packages] Documented package "${dep}" under ${ws.key} in ${stackDocPath} is NOT installed in ${ws.pkgFile}`
        );
      }
    }
  }
}

function normalizeEndpointPath(base, subPath) {
  const joined = `${base}${subPath === '/' ? '' : subPath}`.replace(/\/+/g, '/');
  return joined.length > 1 ? joined.replace(/\/$/, '') : joined;
}

function checkApiRouteParity(errors) {
  const apiDocPath = 'knowledge-base/04-api-and-shared-contracts.md';
  if (!fs.existsSync(toAbs(apiDocPath))) {
    return;
  }
  const apiDoc = readText(apiDocPath);

  const moduleMounts = [
    { base: '/api/health', routeFile: 'apps/server/src/modules/health/health.routes.js' },
    { base: '/api/auth', routeFile: 'apps/server/src/modules/auth/auth.routes.js' },
    { base: '/api/photos', routeFile: 'apps/server/src/modules/photos/photos.routes.js' },
    { base: '/api/albums', routeFile: 'apps/server/src/modules/albums/albums.routes.js' },
    { base: '/api/exports', routeFile: 'apps/server/src/modules/exports/exports.routes.js' },
    { base: '/api/shares', routeFile: 'apps/server/src/modules/shares/shares.routes.js' },
    { base: '/api/together', routeFile: 'apps/server/src/modules/together/together.routes.js' },
  ];

  // Ensure apps/server/src/modules/index.js didn't add an undocumented top-level module
  const modulesIndex = readText('apps/server/src/modules/index.js');
  const routerUseMatches = [...modulesIndex.matchAll(/router\.use\(([^,]+),\s*([A-Za-z0-9_]+)\)/g)];
  if (routerUseMatches.length !== moduleMounts.length) {
    errors.push(
      `[API] apps/server/src/modules/index.js mounts ${routerUseMatches.length} routers, but verify-kb expects ${moduleMounts.length}. Update both 04-api-and-shared-contracts.md and scripts/verify-kb.mjs.`
    );
  }

  const routeRegex = /\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/g;
  for (const mount of moduleMounts) {
    const source = readText(mount.routeFile);
    for (const match of source.matchAll(routeRegex)) {
      const method = match[1].toUpperCase();
      const fullPath = normalizeEndpointPath(mount.base, match[2]);
      const expectedRowPattern = new RegExp(
        `\\|\\s*\`${method}\`\\s*\\|\\s*\`${fullPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\``
      );
      if (!expectedRowPattern.test(apiDoc)) {
        errors.push(
          `[API] Live route "${method} ${fullPath}" (from ${mount.routeFile}) is missing from ${apiDocPath}`
        );
      }
    }
  }
}

function checkDatabaseTableParity(errors) {
  const dbDocPath = 'knowledge-base/05-database-and-storage.md';
  if (!fs.existsSync(toAbs(dbDocPath))) {
    return;
  }
  const dbDoc = readText(dbDocPath);
  const migrationsDir = toAbs('apps/server/src/db/migrations');
  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort();

  const tables = new Set();
  for (const file of sqlFiles) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    for (const match of sql.matchAll(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([a-z_][a-z0-9_]*)/gi)) {
      tables.add(match[1].toLowerCase());
    }
  }

  for (const table of tables) {
    const pattern = new RegExp(`\\|\\s*\`${table}\`\\s*\\|`);
    if (!pattern.test(dbDoc)) {
      errors.push(`[DB] Migrated SQL table "${table}" is missing from ${dbDocPath}`);
    }
  }
}

function checkEnvVarParity(errors) {
  const dbDocPath = 'knowledge-base/05-database-and-storage.md';
  if (!fs.existsSync(toAbs(dbDocPath))) {
    return;
  }
  const dbDoc = readText(dbDocPath);
  const envExample = readText('.env.example');

  for (const line of envExample.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const keyMatch = trimmed.match(/^([A-Z0-9_]+)=/);
    if (!keyMatch) {
      continue;
    }
    const envKey = keyMatch[1];
    const docPattern = new RegExp(`\`${envKey}\``);
    if (!docPattern.test(dbDoc)) {
      errors.push(`[Env] Environment variable "${envKey}" from .env.example is missing from ${dbDocPath}`);
    }
  }
}

function checkBannedTerms(errors) {
  for (const relPath of SYNCED_ACTIVE_DOCS) {
    if (!fs.existsSync(toAbs(relPath))) {
      continue;
    }
    const cleaned = stripTaggedBlocks(readText(relPath), 'allow-banned-terms');
    const lines = cleaned.split(/\r?\n/);

    lines.forEach((line, index) => {
      for (const banned of BANNED_PATTERNS) {
        if (banned.regex.test(line)) {
          errors.push(
            `[Banned Claim] ${relPath}:${index + 1} mentions stale/uninstalled "${banned.label}" outside an allow-banned-terms block`
          );
        }
      }
    });
  }
}

function main() {
  const errors = [];

  checkRequiredFilesAndRouters(errors);
  checkFilePathIntegrity(errors);
  checkPackageParity(errors);
  checkApiRouteParity(errors);
  checkDatabaseTableParity(errors);
  checkEnvVarParity(errors);
  checkBannedTerms(errors);

  if (errors.length > 0) {
    console.error(`Knowledge Base verification FAILED with ${errors.length} issue(s):\n`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Knowledge Base verification PASSED (${SYNCED_ACTIVE_DOCS.length} active docs & routers checked against live code, packages, API routes, SQL tables, and .env.example).`
  );
}

main();
