import { describe, it, expect } from 'vitest';
import {
  FileTooLargeError,
  DropboxApiError,
  mapDropboxError,
  UPLOAD_ERROR_CATALOG,
  SHARE_ERROR_CATALOG,
} from '../errors.js';

describe('FileTooLargeError', () => {
  it('includes file size in MiB in message', () => {
    const FILE_SIZE_200_MIB = 200 * 1024 * 1024;
    const error = new FileTooLargeError(FILE_SIZE_200_MIB);
    expect(error.message).toContain('200.0 MiB');
    expect(error.message).toContain('150 MiB');
  });

  it('has name FileTooLargeError', () => {
    const FILE_SIZE_1_MIB = 1024 * 1024;
    const error = new FileTooLargeError(FILE_SIZE_1_MIB);
    expect(error.name).toBe('FileTooLargeError');
  });
});

describe('DropboxApiError', () => {
  it('extracts .tag from error body', () => {
    const errorBody = { error: { '.tag': 'payload_too_large' } };
    const error = new DropboxApiError('upload', errorBody);
    expect(error.tag).toBe('payload_too_large');
  });

  it('extracts tag from error_summary when .tag missing', () => {
    const errorBody = { error_summary: 'payload_too_large/...' };
    const error = new DropboxApiError('upload', errorBody);
    expect(error.tag).toBe('payload_too_large');
  });

  it('maps settings_error to team-specific message for share operation', () => {
    const errorBody = { error: { '.tag': 'settings_error' } };
    const error = new DropboxApiError('share', errorBody);
    expect(error.message).toContain('Business accounts');
  });
});

describe('mapDropboxError', () => {
  it('returns catalog entry for known upload tag', () => {
    const entry = mapDropboxError('content_hash_mismatch', 'upload');
    expect(entry.message).toContain('integrity check');
  });

  it('returns catalog entry for known share tag', () => {
    const entry = mapDropboxError('email_not_verified', 'share');
    expect(entry.message).toContain('email');
  });

  it('returns fallback with raw tag for unknown tag', () => {
    const entry = mapDropboxError('something_unknown', 'upload');
    expect(entry.message).toContain('something_unknown');
  });
});
