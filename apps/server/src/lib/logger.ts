// One place for log lines, so tests can watch them and a better logger can replace it later.
// Quiet while the tests run.
const isQuiet = process.env.NODE_ENV === 'test';

export const logger = {
  info(message: string): void {
    if (!isQuiet) console.info(message);
  },
  warn(message: string): void {
    if (!isQuiet) console.warn(message);
  },
  error(message: string, error?: unknown): void {
    if (!isQuiet) console.error(message, error);
  },
};
