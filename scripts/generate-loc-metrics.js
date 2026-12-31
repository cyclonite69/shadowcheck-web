#!/usr/bin/env node

'use strict';

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'docs', 'metrics', 'lines-of-code.md');
const CLOC_BIN = path.join(ROOT_DIR, 'node_modules', '.bin', 'cloc');
const CLOC_ARGS = [
  '.',
  '--exclude-dir=node_modules,dist,.git,.claude,coverage',
  '--include-lang=TypeScript,JavaScript,SQL,CSS',
  '--md',
];

/**
 * Split a markdown table row into trimmed cells.
 * Accepts both compact `cloc --md` rows and Prettier-padded rows.
 *
 * @param {string} line
 * @returns {string[]}
 */
function splitTableRow(line) {
  return String(line)
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

/**
 * @param {string} line
 * @returns {boolean}
 */
function isTableRow(line) {
  return String(line).includes('|');
}

/**
 * Extract a normalized language-count table from a LOC metrics markdown document.
 * Timestamp, SHA, cloc timing, padding, and leading pipes are excluded so
 * unchanged counts do not rewrite the tracked file.
 *
 * @param {string} markdown
 * @returns {string}
 */
function extractLocTable(markdown) {
  const lines = String(markdown || '').split(/\r?\n/);
  const start = lines.findIndex((line) => {
    const cells = splitTableRow(line);
    return cells[0] === 'Language' && cells.includes('files');
  });
  if (start === -1) {
    return '';
  }

  const rows = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!isTableRow(line)) {
      break;
    }
    const cells = splitTableRow(line);
    if (cells.every((cell) => /^:?-+:?$/.test(cell) || cell === '--------')) {
      continue;
    }
    if (cells.length < 5) {
      continue;
    }
    rows.push(cells.slice(0, 5).join('|'));
    if (cells[0] === 'SUM:') {
      break;
    }
  }
  return rows.join('\n');
}

/**
 * @param {string} existingMarkdown
 * @param {string} nextMarkdown
 * @returns {boolean}
 */
function locTableChanged(existingMarkdown, nextMarkdown) {
  const existingTable = extractLocTable(existingMarkdown);
  const nextTable = extractLocTable(nextMarkdown);
  return existingTable === '' || nextTable === '' || existingTable !== nextTable;
}

/**
 * @param {{ generatedAt: string, sha: string, clocMarkdown: string }} input
 * @returns {string}
 */
function buildMetricsMarkdown({ generatedAt, sha, clocMarkdown }) {
  return `# LOC Metrics\n_Generated: ${generatedAt} | SHA: ${sha}_\n\n${String(clocMarkdown).replace(/^\uFEFF/, '')}`;
}

function readExistingMetrics() {
  try {
    return fs.readFileSync(OUTPUT_PATH, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return '';
    }
    throw error;
  }
}

function runCloc() {
  return execFileSync(CLOC_BIN, CLOC_ARGS, {
    cwd: ROOT_DIR,
    encoding: 'utf8',
  });
}

function currentStamp() {
  const generatedAt = execFileSync('date', { encoding: 'utf8' }).trim();
  const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: ROOT_DIR,
    encoding: 'utf8',
  }).trim();
  return { generatedAt, sha };
}

function generateLocMetrics({ force = false } = {}) {
  const nextMarkdown = buildMetricsMarkdown({
    ...currentStamp(),
    clocMarkdown: runCloc(),
  });
  const existingMarkdown = readExistingMetrics();

  if (!force && !locTableChanged(existingMarkdown, nextMarkdown)) {
    return { wrote: false, path: OUTPUT_PATH };
  }

  fs.writeFileSync(OUTPUT_PATH, nextMarkdown);
  return { wrote: true, path: OUTPUT_PATH };
}

if (require.main === module) {
  const result = generateLocMetrics({ force: process.argv.includes('--force') });
  if (result.wrote) {
    console.log(`Updated ${path.relative(ROOT_DIR, result.path)}`);
  } else {
    console.log(`LOC table unchanged; left ${path.relative(ROOT_DIR, result.path)} as-is`);
  }
}

module.exports = {
  extractLocTable,
  locTableChanged,
  buildMetricsMarkdown,
  generateLocMetrics,
};
