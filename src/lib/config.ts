import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Credentials } from '../types/index.js';

export const CONFIG_DIR = join(homedir(), '.dbx-cli');
export const CREDENTIALS_FILE = join(CONFIG_DIR, 'credentials.json');

const DIR_PERMISSIONS = 0o700;
const FILE_PERMISSIONS = 0o600;

/** Create ~/.dbx-cli/ with 0700 permissions, idempotent via recursive: true. */
export async function ensureConfigDir(): Promise<void> {
  await mkdir(CONFIG_DIR, { recursive: true, mode: DIR_PERMISSIONS });
}

/** Read credentials from disk, returning null if file is missing or invalid. */
export async function readCredentials(): Promise<Credentials | null> {
  try {
    const data = await readFile(CREDENTIALS_FILE, 'utf-8');
    return JSON.parse(data) as Credentials;
  } catch {
    return null;
  }
}

/** Write credentials to disk with 0600 permissions. */
export async function writeCredentials(credentials: Credentials): Promise<void> {
  await writeFile(
    CREDENTIALS_FILE,
    JSON.stringify(credentials, null, 2),
    { mode: FILE_PERMISSIONS }
  );
}

/** Delete credentials file. No-op if already absent (idempotent per D-02). */
export async function deleteCredentials(): Promise<void> {
  try {
    await unlink(CREDENTIALS_FILE);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

/**
 * Create a config store bound to a custom base path.
 * Production code uses the module-level exports (bound to ~/.dbx-cli/).
 * Tests use this factory with a temp directory for isolation.
 */
export function createConfigStore(basePath: string) {
  const configDir = basePath;
  const credentialsFile = join(basePath, 'credentials.json');

  return {
    configDir,
    credentialsFile,

    async ensureConfigDir(): Promise<void> {
      await mkdir(configDir, { recursive: true, mode: DIR_PERMISSIONS });
    },

    async readCredentials(): Promise<Credentials | null> {
      try {
        const data = await readFile(credentialsFile, 'utf-8');
        return JSON.parse(data) as Credentials;
      } catch {
        return null;
      }
    },

    async writeCredentials(credentials: Credentials): Promise<void> {
      await writeFile(
        credentialsFile,
        JSON.stringify(credentials, null, 2),
        { mode: FILE_PERMISSIONS }
      );
    },

    async deleteCredentials(): Promise<void> {
      try {
        await unlink(credentialsFile);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    },
  };
}
