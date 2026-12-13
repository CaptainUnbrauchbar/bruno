// Checks that .gitmodules and the pinned submodule commits are consistent and that every pinned commit exists on
// GitHub. Needs no checked-out submodules and no dependencies (Node 24+).
//
// A private submodule can only be verified with a token that may read it: set SUBMODULES_TOKEN. Without one the
// check for that submodule is skipped with a warning instead of failing.
import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const inActions = process.env.GITHUB_ACTIONS === 'true';
const warn = (message) => console.log(inActions ? `::warning::${message}` : `WARNING: ${message}`);

const errors = [];

// --- .gitmodules ----------------------------------------------------------------------------------------------
const modules = new Map();
for (const line of git('config', '-f', '.gitmodules', '--get-regexp', '^submodule\\.').split('\n')) {
  const match = /^submodule\.(.+)\.(path|url|branch)\s+(.*)$/.exec(line);
  if (!match) continue;
  const [, name, key, value] = match;
  modules.set(name, { ...modules.get(name), [key]: value });
}

// --- pinned commits (gitlinks) --------------------------------------------------------------------------------
const pins = new Map();
for (const line of git('ls-files', '-s').split('\n')) {
  const match = /^160000 ([0-9a-f]{40}) \d\t(.+)$/.exec(line);
  if (match) pins.set(match[2], match[1]);
}

for (const [name, module] of modules) {
  if (!module.path || !module.url) errors.push(`${name}: path or url is missing in .gitmodules`);
  else if (!pins.has(module.path)) errors.push(`${name}: no pinned commit for ${module.path}`);
  if (!module.branch) errors.push(`${name}: no branch set in .gitmodules (needed for updates)`);
}
for (const path of pins.keys()) {
  if (![...modules.values()].some((module) => module.path === path)) {
    errors.push(`${path}: pinned commit without an entry in .gitmodules`);
  }
}

// --- do the pinned commits exist on GitHub? -------------------------------------------------------------------
const token = process.env.SUBMODULES_TOKEN || process.env.GITHUB_TOKEN || '';
const github = (path) =>
  fetch(`https://api.github.com/${path}`, {
    headers: {
      accept: 'application/vnd.github+json',
      'user-agent': 'check-submodules',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });

for (const [name, module] of modules) {
  const sha = pins.get(module.path);
  const repo = /^https:\/\/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/.exec(module.url ?? '')?.[1];
  if (!sha) continue;
  if (!repo) {
    errors.push(`${name}: url is not an https GitHub address: ${module.url}`);
    continue;
  }

  const repoResponse = await github(`repos/${repo}`);
  if (repoResponse.status === 404 || repoResponse.status === 403 || repoResponse.status === 401) {
    warn(`${name}: ${repo} is not readable with the available token – pinned commit not verified`);
    continue;
  }
  if (!repoResponse.ok) {
    errors.push(`${name}: GitHub answered ${repoResponse.status} for ${repo}`);
    continue;
  }

  const commitResponse = await github(`repos/${repo}/commits/${sha}`);
  if (!commitResponse.ok) {
    errors.push(`${name}: pinned commit ${sha.slice(0, 7)} does not exist in ${repo} (was it pushed?)`);
    continue;
  }

  // Informational: a pin outside the tracked branch is allowed during development, but worth seeing.
  const compare = await github(`repos/${repo}/compare/${module.branch}...${sha}`);
  const status = compare.ok ? (await compare.json()).status : 'unknown';
  if (status === 'identical' || status === 'behind') {
    console.log(`ok   ${name} @ ${sha.slice(0, 7)} (${status === 'identical' ? 'tip of' : 'on'} ${module.branch})`);
  } else {
    warn(`${name} @ ${sha.slice(0, 7)} is not on ${module.branch} of ${repo} (${status})`);
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(inActions ? `::error::${error}` : `ERROR: ${error}`);
  process.exit(1);
}
console.log(`${modules.size} submodules checked.`);
