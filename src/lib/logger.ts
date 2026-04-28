import { chalkStderr } from 'chalk';

/** Log an error message to stderr with red [error] prefix when TTY. */
export function logError(message: string): void {
  const prefix = chalkStderr.red('[error]');
  console.error(`${prefix} ${message}`);
}

/** Log a warning message to stderr with yellow [warn] prefix when TTY. */
export function logWarn(message: string): void {
  const prefix = chalkStderr.yellow('[warn]');
  console.error(`${prefix} ${message}`);
}

/** Log an info message to stderr with blue [info] prefix when TTY. */
export function logInfo(message: string): void {
  const prefix = chalkStderr.blue('[info]');
  console.error(`${prefix} ${message}`);
}
