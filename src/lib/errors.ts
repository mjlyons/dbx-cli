import type { ErrorCatalogEntry } from '../types/index.js';

/** Error thrown when a file exceeds the 150 MiB upload limit. */
export class FileTooLargeError extends Error {
  constructor(fileSize: number) {
    const sizeMiB = (fileSize / 1024 / 1024).toFixed(1);
    super(`File is too large (${sizeMiB} MiB). Maximum allowed size is 150 MiB.`);
    this.name = 'FileTooLargeError';
  }
}

/** Error thrown when the Dropbox API returns a structured error response. */
export class DropboxApiError extends Error {
  readonly tag: string;

  constructor(operation: string, errorBody: Record<string, unknown>, status?: number, rawText?: string) {
    const tag = extractTag(errorBody);
    const entry = mapDropboxError(tag, operation, errorBody, status, rawText);
    super(entry.message);
    this.name = 'DropboxApiError';
    this.tag = tag;
  }
}

/** Extract the .tag value from a Dropbox error response body. */
function extractTag(errorBody: Record<string, unknown>): string {
  const error = errorBody.error as Record<string, unknown> | undefined;
  if (error && typeof error['.tag'] === 'string') {
    return error['.tag'];
  }
  const summary = errorBody.error_summary;
  if (typeof summary === 'string') {
    return summary.split('/')[0];
  }
  return 'unknown';
}

/** Known upload error tags mapped to human-readable messages. */
export const UPLOAD_ERROR_CATALOG: Record<string, ErrorCatalogEntry> = {
  'payload_too_large': {
    message: 'File exceeds the 150 MiB upload limit.',
    exitCode: 1,
  },
  'content_hash_mismatch': {
    message: 'File integrity check failed -- the uploaded content did not match the expected hash. Please try again.',
    exitCode: 1,
  },
  'no_write_permission': {
    message: 'No write permission to the destination folder.',
    exitCode: 1,
  },
  'insufficient_space': {
    message: 'Not enough space in your Dropbox to upload this file.',
    exitCode: 1,
  },
  'disallowed_name': {
    message: 'The file name is not allowed by Dropbox.',
    exitCode: 1,
  },
};

/** Known share error tags mapped to human-readable messages. */
export const SHARE_ERROR_CATALOG: Record<string, ErrorCatalogEntry> = {
  'email_not_verified': {
    message: 'Your Dropbox email is not verified. Verify your email at dropbox.com and try again.',
    exitCode: 1,
  },
  'shared_link_already_exists': {
    message: 'A shared link already exists for this file.',
    exitCode: 1,
  },
  'settings_error': {
    message: 'Invalid sharing settings. If you used --audience=team, this is only available for Dropbox Business accounts. Use --audience anyone or --audience invite-only instead.',
    exitCode: 1,
  },
  'access_denied': {
    message: 'You do not have permission to share this file.',
    exitCode: 1,
  },
};

/**
 * Map a Dropbox API .tag error value to a human-readable message.
 * Returns catalog entry if found, otherwise a fallback with the raw tag.
 */
export function mapDropboxError(tag: string, operation: string, errorBody?: Record<string, unknown>, status?: number, rawText?: string): ErrorCatalogEntry {
  const catalog = operation === 'upload' ? UPLOAD_ERROR_CATALOG : SHARE_ERROR_CATALOG;
  const entry = catalog[tag];
  if (entry) {
    return entry;
  }
  const statusStr = status ? ` (HTTP ${status})` : '';
  const detail = tag !== 'unknown'
    ? tag
    : (rawText?.trim() || JSON.stringify(errorBody ?? {}));
  return { message: `Dropbox API error (${operation})${statusStr}: ${detail}`, exitCode: 1 };
}
