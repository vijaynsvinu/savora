// Claude Code hook, when Claude is about to finish: if code changed, runs
// lint, typecheck and the tests for the packages that changed (and the ones
// that use them), the same checks CI runs. If anything fails, it exits with 2,
// so Claude keeps working and fixes it instead of stopping on a red check.
// Settings: .claude/settings.json. Explained in docs/claude-code.md.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

const readInput = () => {
  try {
    return JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return {};
  }
};

// Claude is already fixing what this hook found last time: let it stop,
// so the hook can never keep it going for ever
if (readInput().stop_hook_active) process.exit(0);

const run = (command, args) =>
  spawnSync(command, args, {
    cwd: projectDir,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 64 * 1024 * 1024,
  });

const status = run('git', ['status', '--porcelain', '-z']);

if (status.status !== 0) process.exit(0);

// With -z a rename or copy (`R  new`) is followed by one more entry holding only the old path
const entries = status.stdout.split('\0');
const paths = [];

for (let i = 0; i < entries.length; i += 1) {
  const entry = entries[i];

  paths.push(entry.slice(3));
  if (/^[RC]/.test(entry)) i += 1;
}

const changedCode = paths.filter(
  (path) =>
    /\.(ts|tsx|js|mjs|cjs|json|prisma)$/.test(path) &&
    !path.startsWith('docs/'),
);

if (changedCode.length === 0) process.exit(0);

// Only the packages changed since the last commit, plus the ones that use them
const check = run('pnpm', [
  'turbo',
  'run',
  'lint',
  'typecheck',
  'test',
  '--filter=...[HEAD]',
  '--output-logs=errors-only',
]);

if (check.status !== 0) {
  const output = `${check.stdout}\n${check.stderr}`.trim().split('\n');

  process.stderr.write(
    `Lint, typecheck or tests failed for the changed packages. Fix this before finishing (the last lines):\n${output.slice(-80).join('\n')}\n`,
  );
  process.exit(2);
}

process.exit(0);
