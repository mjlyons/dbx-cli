import { describe, it, expect, beforeAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);

const runCli = (...args: string[]) =>
  exec('node', ['dist/index.js', ...args], {
    cwd: new URL('../../../', import.meta.url).pathname,
    env: {
      ...process.env,
      // Use a non-existent HOME to ensure no real credentials interfere
      HOME: '/tmp/dbx-cli-test-nonexistent',
    },
  });

describe('CLI commands (integration)', () => {
  beforeAll(async () => {
    const projectRoot = new URL('../../../', import.meta.url).pathname;
    await exec('npx', ['tsc'], { cwd: projectRoot });
  }, 30_000);

  it('--help lists auth and create-shared-link commands', async () => {
    const { stdout } = await runCli('--help');
    expect(stdout).toContain('auth');
    expect(stdout).toContain('create-shared-link');
  });

  it('auth --help shows auth description', async () => {
    const { stdout } = await runCli('auth', '--help');
    expect(stdout).toContain('Authenticate with Dropbox');
  });

  it('create-shared-link --help shows file-path argument', async () => {
    const { stdout } = await runCli('create-shared-link', '--help');
    expect(stdout).toContain('file-path');
  });

  it('--help lists logout command', async () => {
    const { stdout } = await runCli('--help');
    expect(stdout).toContain('logout');
  });

  it('logout prints success to stderr and exits 0', async () => {
    const { stderr } = await runCli('logout');
    expect(stderr).toContain('Logged out');
  });

  it('create-shared-link without auth exits non-zero with error message', async () => {
    try {
      await runCli('create-shared-link', 'test.txt');
      // If we get here, the command did not exit non-zero
      expect.fail('Expected command to exit non-zero');
    } catch (error: unknown) {
      const execError = error as { stderr: string; code: number };
      expect(execError.stderr).toContain('Not authenticated');
      expect(execError.code).not.toBe(0);
    }
  });
});
