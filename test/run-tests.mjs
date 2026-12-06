#!/usr/bin/env node
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const testDir = fileURLToPath(new URL('./', import.meta.url));

function discoverTests(dir, relPrefix = '') {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files = [];
  const subdirs = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      subdirs.push(entry.name);
    } else if (entry.isFile() && entry.name.endsWith('-test.mjs')) {
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      files.push({ relPath, absPath: join(dir, entry.name) });
    }
  }
  files.sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0));
  subdirs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const results = [...files];
  for (const subdir of subdirs) {
    const nextPrefix = relPrefix ? `${relPrefix}/${subdir}` : subdir;
    results.push(...discoverTests(join(dir, subdir), nextPrefix));
  }
  return results;
}

const tests = discoverTests(testDir);
for (const { relPath, absPath } of tests) {
  console.log(`\n=== ${relPath} ===`);
  const result = spawnSync(process.execPath, [absPath], { cwd: root, stdio: 'inherit', timeout: 180_000 });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`\nAll ${tests.length} test suites passed.`);
