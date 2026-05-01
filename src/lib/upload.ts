import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { getValidToken } from './token.js';
import { computeDropboxContentHashFromBuffer } from './content-hash.js';
import { FileTooLargeError, DropboxApiError } from './errors.js';
import type { UploadResult } from '../types/index.js';

/** 150 MiB in bytes -- Dropbox /2/files/upload single-call limit. */
export const MAX_FILE_SIZE = 150 * 1024 * 1024;

const UPLOAD_URL = 'https://content.dropboxapi.com/2/files/upload';

/** Callback invoked with upload progress (bytes read so far, total bytes). */
export type ProgressCallback = (bytesRead: number, totalBytes: number) => void;

/**
 * Upload a local file to the Dropbox app folder under /share-link/{filename}.
 *
 * Validates size, computes content hash, sends via single-call upload,
 * and returns the Dropbox file metadata on success.
 */
export async function uploadFile(
  localPath: string,
  onProgress?: ProgressCallback,
): Promise<UploadResult> {
  // 1. File size check (FILE-05) -- reject before any API call
  const fileStat = await stat(localPath);
  if (fileStat.size > MAX_FILE_SIZE) {
    throw new FileTooLargeError(fileStat.size);
  }

  // 2. Read file into buffer (acceptable up to 150 MiB for CLI use)
  const fileBuffer = await readFile(localPath);

  // 3. Compute Dropbox content hash from buffer (FILE-02) -- avoids TOCTOU re-read
  const contentHash = computeDropboxContentHashFromBuffer(fileBuffer);

  // 4. Report initial progress
  if (onProgress) {
    onProgress(0, fileStat.size);
  }

  // 5. Get auth token
  const token = await getValidToken();

  // 6. Build Dropbox-API-Arg header (FILE-01, FILE-03)
  // Uses basename to prevent path traversal (T-03-03)
  const filename = basename(localPath);
  const dropboxApiArg = JSON.stringify({
    path: `/share-link/${filename}`,
    mode: 'add',
    autorename: true,
    strict_conflict: true,
    mute: false,
    content_hash: contentHash,
  });

  // 7. Make upload request (token over HTTPS only -- T-03-04)
  const response = await fetch(UPLOAD_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Dropbox-API-Arg': dropboxApiArg,
      'Content-Type': 'application/octet-stream',
    },
    body: fileBuffer,
  });

  // 8. Report completion progress
  if (onProgress) {
    onProgress(fileStat.size, fileStat.size);
  }

  // 9. Handle errors
  if (!response.ok) {
    const rawText = await response.text();
    let errorBody: Record<string, unknown> = {};
    try { errorBody = JSON.parse(rawText); } catch { /* not JSON */ }
    throw new DropboxApiError('upload', errorBody, response.status, rawText);
  }

  // 10. Parse and validate success response
  const result = (await response.json()) as Record<string, unknown>;

  const id = result.id;
  const pathDisplay = result.path_display;
  const name = result.name;
  const size = result.size;
  const responseContentHash = result.content_hash;

  if (
    typeof id !== 'string' ||
    typeof pathDisplay !== 'string' ||
    typeof name !== 'string' ||
    typeof size !== 'number' ||
    typeof responseContentHash !== 'string'
  ) {
    throw new Error('Unexpected response shape from Dropbox upload API');
  }

  return {
    id,
    pathDisplay,
    contentHash: responseContentHash,
    name,
    size,
  };
}
