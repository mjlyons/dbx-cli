import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { stat, rm, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createConfigStore } from '../config.js';
import type { Credentials } from '../../types/index.js';

describe('config', () => {
  let tempDir: string;
  let store: ReturnType<typeof createConfigStore>;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'dbx-cli-test-'));
    const storeDir = join(tempDir, '.dbx-cli');
    store = createConfigStore(storeDir);
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('ensureConfigDir creates directory with 0o700 permissions', async () => {
    await store.ensureConfigDir();

    const dirStat = await stat(store.configDir);
    expect(dirStat.isDirectory()).toBe(true);
    expect(dirStat.mode & 0o777).toBe(0o700);
  });

  it('ensureConfigDir is idempotent', async () => {
    await store.ensureConfigDir();
    await store.ensureConfigDir();

    const dirStat = await stat(store.configDir);
    expect(dirStat.isDirectory()).toBe(true);
  });

  it('readCredentials returns null when file does not exist', async () => {
    await store.ensureConfigDir();

    const result = await store.readCredentials();
    expect(result).toBeNull();
  });

  it('writeCredentials and readCredentials round-trip correctly', async () => {
    await store.ensureConfigDir();

    const credentials: Credentials = {
      accessToken: 'at',
      refreshToken: 'rt',
      expiresAt: 1234567890,
    };

    await store.writeCredentials(credentials);
    const result = await store.readCredentials();

    expect(result).toEqual(credentials);
  });

  it('deleteCredentials removes an existing credentials file', async () => {
    await store.ensureConfigDir();
    await store.writeCredentials({
      accessToken: 'test-access',
      refreshToken: 'test-refresh',
      expiresAt: Date.now() + 3600000,
    });
    await store.deleteCredentials();
    const result = await store.readCredentials();
    expect(result).toBeNull();
  });

  it('deleteCredentials does not throw when file does not exist', async () => {
    await store.ensureConfigDir();
    await expect(store.deleteCredentials()).resolves.toBeUndefined();
  });

  it('writeCredentials creates file with 0o600 permissions', async () => {
    await store.ensureConfigDir();

    const credentials: Credentials = {
      accessToken: 'at',
      refreshToken: 'rt',
      expiresAt: 1234567890,
    };

    await store.writeCredentials(credentials);
    const fileStat = await stat(store.credentialsFile);

    expect(fileStat.mode & 0o777).toBe(0o600);
  });
});
