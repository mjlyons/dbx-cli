import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../token.js', () => ({
  getValidToken: vi.fn(),
}));

vi.mock('../content-hash.js', () => ({
  computeDropboxContentHashFromBuffer: vi.fn(),
}));

vi.mock('node:fs/promises', () => ({
  stat: vi.fn(),
  readFile: vi.fn(),
}));

import { uploadFile, MAX_FILE_SIZE } from '../upload.js';
import { getValidToken } from '../token.js';
import { computeDropboxContentHashFromBuffer } from '../content-hash.js';
import { stat, readFile } from 'node:fs/promises';
import { FileTooLargeError, DropboxApiError } from '../errors.js';

const mockedGetValidToken = vi.mocked(getValidToken);
const mockedComputeHash = vi.mocked(computeDropboxContentHashFromBuffer);
const mockedStat = vi.mocked(stat);
const mockedReadFile = vi.mocked(readFile);

const SUCCESSFUL_UPLOAD_RESPONSE = {
  id: 'id:abc',
  path_display: '/share-link/test.txt',
  content_hash: 'abc123hash',
  name: 'test.txt',
  size: 1024,
};

describe('uploadFile', () => {
  beforeEach(() => {
    vi.restoreAllMocks();

    mockedGetValidToken.mockResolvedValue('test-token');
    mockedComputeHash.mockReturnValue('abc123hash');
    mockedStat.mockResolvedValue({ size: 1024 } as Awaited<ReturnType<typeof stat>>);
    mockedReadFile.mockResolvedValue(Buffer.from('test-content') as never);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(SUCCESSFUL_UPLOAD_RESPONSE),
      }),
    );
  });

  it('rejects files over 150 MiB with FileTooLargeError', async () => {
    const oversizeBytes = 160 * 1024 * 1024;
    mockedStat.mockResolvedValue({ size: oversizeBytes } as Awaited<ReturnType<typeof stat>>);

    await expect(uploadFile('/fake/path')).rejects.toThrow(FileTooLargeError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('includes content_hash in Dropbox-API-Arg header', async () => {
    await uploadFile('/fake/test.txt');

    const fetchMock = vi.mocked(fetch);
    const [, fetchOptions] = fetchMock.mock.calls[0];
    const headers = fetchOptions!.headers as Record<string, string>;
    const dropboxApiArg = JSON.parse(headers['Dropbox-API-Arg']);

    expect(dropboxApiArg.content_hash).toBe('abc123hash');
  });

  it('includes autorename: true in Dropbox-API-Arg header', async () => {
    await uploadFile('/fake/test.txt');

    const fetchMock = vi.mocked(fetch);
    const [, fetchOptions] = fetchMock.mock.calls[0];
    const headers = fetchOptions!.headers as Record<string, string>;
    const dropboxApiArg = JSON.parse(headers['Dropbox-API-Arg']);

    expect(dropboxApiArg.autorename).toBe(true);
    expect(dropboxApiArg.strict_conflict).toBe(true);
  });

  it('sets path to /share-link/{filename}', async () => {
    await uploadFile('/some/dir/photo.png');

    const fetchMock = vi.mocked(fetch);
    const [, fetchOptions] = fetchMock.mock.calls[0];
    const headers = fetchOptions!.headers as Record<string, string>;
    const dropboxApiArg = JSON.parse(headers['Dropbox-API-Arg']);

    expect(dropboxApiArg.path).toBe('/share-link/photo.png');
  });

  it('calls progress callback with 0 and total before upload', async () => {
    const onProgress = vi.fn();

    await uploadFile('/fake/test.txt', onProgress);

    expect(onProgress).toHaveBeenCalledWith(0, 1024);
  });

  it('calls progress callback with total bytes after upload', async () => {
    const onProgress = vi.fn();

    await uploadFile('/fake/test.txt', onProgress);

    expect(onProgress).toHaveBeenCalledWith(1024, 1024);
  });

  it('throws DropboxApiError on non-ok response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        text: () => Promise.resolve(JSON.stringify({ error: { '.tag': 'payload_too_large' } })),
      }),
    );

    await expect(uploadFile('/fake/test.txt')).rejects.toThrow(DropboxApiError);
  });

  it('returns UploadResult on success', async () => {
    const result = await uploadFile('/fake/test.txt');

    expect(result).toEqual({
      id: 'id:abc',
      pathDisplay: '/share-link/test.txt',
      contentHash: 'abc123hash',
      name: 'test.txt',
      size: 1024,
    });
  });
});

describe('MAX_FILE_SIZE', () => {
  it('equals 150 MiB in bytes', () => {
    const expectedBytes = 150 * 1024 * 1024;
    expect(MAX_FILE_SIZE).toBe(expectedBytes);
  });
});
