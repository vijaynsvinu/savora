// Claude Code hook, after every Edit or Write: formats the file with Prettier
// and lints it with ESLint (fixing what it can). If ESLint still finds a
// problem, it exits with 2 so Claude sees the problem and fixes it at once.
// Settings: .claude/settings.json. Explained in docs/claude-code.md.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

const readInput = () => {
  try {
    return JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return {};
  }
};

const input = readInput();
const filePath = input.tool_input?.file_path;

if (!filePath || !existsSync(filePath)) process.exit(0);

// Forward slashes on every system, so the checks below also work on Windows
const relativePath = relative(projectDir, resolve(filePath))
  .split(sep)
  .join('/');

// Leave files outside the repo, generated code and the prototype alone
if (
  relativePath.startsWith('..') ||
  /(^|\/)(node_modules|dist|\.turbo|generated)\//.test(relativePath) ||
  relativePath.startsWith('docs/prototype/')
) {
  process.exit(0);
}

const run = (args) =>
  spawnSync('pnpm', ['exec', ...args], {
    cwd: projectDir,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });

if (/\.(ts|tsx|js|mjs|cjs|json|md|yml|yaml|css|html)$/.test(relativePath)) {
  run(['prettier', '--write', '--log-level', 'warn', relativePath]);
}

if (/\.(ts|tsx|js|mjs|cjs)$/.test(relativePath)) {
  const lint = run([
    'eslint',
    '--fix',
    '--no-warn-ignored',
    '--max-warnings',
    '0',
    relativePath,
  ]);

  if (lint.status !== 0) {
    process.stderr.write(
      `ESLint found problems in ${relativePath}. Fix them before going on:\n${lint.stdout}${lint.stderr}`,
    );
    process.exit(2);
  }
}

process.exit(0);
