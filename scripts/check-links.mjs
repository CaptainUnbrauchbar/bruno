// Checks that relative links in the Markdown files of this repo point to files that exist.
// External links and links into submodules are not followed. No dependencies (Node 24+).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

const files = git('ls-files', '*.md').split('\n').filter(Boolean);
const submodules = git('ls-files', '-s')
  .split('\n')
  .filter((line) => line.startsWith('160000 '))
  .map((line) => line.split('\t')[1]);

const errors = [];
let checked = 0;

for (const file of files) {
  // Drop fenced code blocks: they may contain bracket-paren sequences that are not links.
  const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '');

  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:|#)/.test(target)) continue;

    const path = normalize(join(dirname(file), decodeURIComponent(target.split('#')[0]))).replaceAll('\\', '/');
    if (submodules.some((submodule) => path === submodule || path.startsWith(`${submodule}/`))) continue;

    checked += 1;
    if (!existsSync(path)) errors.push(`${file}: link target not found: ${target}`);
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(error);
  process.exit(1);
}
console.log(`${checked} relative links in ${files.length} Markdown files resolve.`);
