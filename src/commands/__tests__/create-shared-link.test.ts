import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../lib/auth-guard.js', () => ({
  requireAuth: vi.fn(),
}));
vi.mock('../../lib/upload.js', () => ({
  uploadFile: vi.fn(),
}));
vi.mock('../../lib/share.js', () => ({
  createSharedLink: vi.fn(),
}));
vi.mock('../../lib/logger.js', () => ({
  logError: vi.fn(),
  logInfo: vi.fn(),
}));

import { Command } from 'commander';
import { requireAuth } from '../../lib/auth-guard.js';
import { uploadFile } from '../../lib/upload.js';
import { createSharedLink } from '../../lib/share.js';
import { logError } from '../../lib/logger.js';
import { FileTooLargeError, DropboxApiError } from '../../lib/errors.js';
import { registerCreateSharedLinkCommand } from '../create-shared-link.js';
import type { UploadResult, ShareResult } from '../../types/index.js';

const TEST_UPLOAD_RESULT: UploadResult = {
  id: 'id:test-file-id',
  pathDisplay: '/share-link/test.txt',
  contentHash: 'abc123',
  name: 'test.txt',
  size: 1024,
};

const TEST_SHARE_RESULT: ShareResult = {
  url: 'https://www.dropbox.com/s/abc123/test.txt?dl=0',
  id: 'id:shared-link-id',
  pathLower: '/share-link/test.txt',
};

let stdoutOutput: string;
let processExitCode: number | undefined;

function createTestProgram(): Command {
  const program = new Command();
  program.exitOverride();
  registerCreateSharedLinkCommand(program);
  return program;
}

async function runCommand(...args: string[]): Promise<void> {
  const program = createTestProgram();
  await program.parseAsync(['node', 'test', 'create-shared-link', ...args]);
}

describe('create-shared-link command', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    stdoutOutput = '';
    processExitCode = undefined;

    vi.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => {
      stdoutOutput += chunk.toString();
      return true;
    });
    vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null) => {
      processExitCode = typeof code === 'number' ? code : undefined;
      throw new Error('process.exit');
    });

    vi.mocked(requireAuth).mockResolvedValue(undefined);
    vi.mocked(uploadFile).mockResolvedValue(TEST_UPLOAD_RESULT);
    vi.mocked(createSharedLink).mockResolvedValue(TEST_SHARE_RESULT);
  });

  it('prints only the shared link URL to stdout by default', async () => {
    await runCommand('/fake/test.txt');

    expect(stdoutOutput).toBe('https://www.dropbox.com/s/abc123/test.txt?dl=0\n');
    expect(logError).not.toHaveBeenCalled();
  });

  it('prints JSON to stdout with --json flag', async () => {
    await runCommand('/fake/test.txt', '--json');

    const output = JSON.parse(stdoutOutput);
    expect(output.url).toBe('https://www.dropbox.com/s/abc123/test.txt?dl=0');
    expect(output.dropbox_path).toBe('/share-link/test.txt');
    expect(output.file_id).toBe('id:test-file-id');
  });

  it('prints raw URL with --raw flag', async () => {
    await runCommand('/fake/test.txt', '--raw');

    expect(stdoutOutput).toBe('https://www.dropbox.com/s/abc123/test.txt?raw=1\n');
    expect(logError).not.toHaveBeenCalled();
  });

  it('prints raw URL in JSON output with --raw and --json flags', async () => {
    await runCommand('/fake/test.txt', '--raw', '--json');

    const output = JSON.parse(stdoutOutput);
    expect(output.url).toBe('https://www.dropbox.com/s/abc123/test.txt?raw=1');
    expect(output.dropbox_path).toBe('/share-link/test.txt');
    expect(output.file_id).toBe('id:test-file-id');
  });

  it('prints preview URL without --raw flag (no regression)', async () => {
    await runCommand('/fake/test.txt');

    expect(stdoutOutput).toBe('https://www.dropbox.com/s/abc123/test.txt?dl=0\n');
  });

  it('passes audience to createSharedLink when --audience provided', async () => {
    await runCommand('/fake/test.txt', '--audience', 'anyone');

    expect(vi.mocked(createSharedLink)).toHaveBeenCalledWith('/share-link/test.txt', 'anyone');
  });

  it('passes undefined audience when --audience not provided', async () => {
    await runCommand('/fake/test.txt');

    expect(vi.mocked(createSharedLink)).toHaveBeenCalledWith('/share-link/test.txt', undefined);
  });

  it('calls requireAuth before upload', async () => {
    await runCommand('/fake/test.txt');

    expect(requireAuth).toHaveBeenCalled();
    expect(uploadFile).toHaveBeenCalled();
  });

  it('exits with code 1 when FileTooLargeError is thrown', async () => {
    const FILE_SIZE_200_MIB = 200 * 1024 * 1024;
    vi.mocked(uploadFile).mockRejectedValue(new FileTooLargeError(FILE_SIZE_200_MIB));

    try {
      await runCommand('/fake/test.txt');
    } catch {
      // process.exit throws
    }

    expect(processExitCode).toBe(1);
    expect(logError).toHaveBeenCalledWith(expect.stringContaining('150 MiB'));
  });

  it('exits with code 1 when DropboxApiError is thrown', async () => {
    const settingsErrorBody = { error: { '.tag': 'settings_error' } };
    vi.mocked(createSharedLink).mockRejectedValue(new DropboxApiError('share', settingsErrorBody));

    try {
      await runCommand('/fake/test.txt', '--audience', 'team');
    } catch {
      // process.exit throws
    }

    expect(processExitCode).toBe(1);
    expect(logError).toHaveBeenCalledWith(expect.stringContaining('Business accounts'));
  });

  it('rejects invalid audience values', async () => {
    try {
      await runCommand('/fake/test.txt', '--audience', 'invalid');
    } catch {
      // process.exit throws
    }

    expect(processExitCode).toBe(1);
    expect(logError).toHaveBeenCalledWith(expect.stringContaining('Invalid audience'));
  });

  it('passes progress callback to uploadFile', async () => {
    await runCommand('/fake/test.txt');

    const uploadCall = vi.mocked(uploadFile).mock.calls[0];
    const progressCallback = uploadCall[1];
    expect(typeof progressCallback).toBe('function');
  });
});
