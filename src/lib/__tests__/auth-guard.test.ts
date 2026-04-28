import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../token.js', () => ({
  getValidToken: vi.fn(),
  AuthRequiredError: class AuthRequiredError extends Error {
    constructor() {
      super('auth required');
      this.name = 'AuthRequiredError';
    }
  },
  TokenRefreshError: class TokenRefreshError extends Error {
    constructor(msg: string) {
      super(msg);
      this.name = 'TokenRefreshError';
    }
  },
}));

vi.mock('../logger.js', () => ({
  logError: vi.fn(),
}));

import { requireAuth } from '../auth-guard.js';
import { getValidToken, AuthRequiredError, TokenRefreshError } from '../token.js';
import { logError } from '../logger.js';

const mockedGetValidToken = vi.mocked(getValidToken);
const mockedLogError = vi.mocked(logError);

describe('requireAuth', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('process.exit');
    });
  });

  it('does not exit when getValidToken succeeds', async () => {
    mockedGetValidToken.mockResolvedValue('valid-token');

    await requireAuth();
    expect(process.exit).not.toHaveBeenCalled();
  });

  it('exits with code 1 when getValidToken throws AuthRequiredError', async () => {
    mockedGetValidToken.mockRejectedValue(new AuthRequiredError());

    await expect(requireAuth()).rejects.toThrow('process.exit');
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('logs re-auth message on AuthRequiredError', async () => {
    mockedGetValidToken.mockRejectedValue(new AuthRequiredError());

    await expect(requireAuth()).rejects.toThrow('process.exit');
    expect(mockedLogError).toHaveBeenCalledWith(
      "Not authenticated. Run 'dbx-cli auth' to connect your Dropbox account.",
    );
  });

  it('exits with code 1 when getValidToken throws TokenRefreshError', async () => {
    mockedGetValidToken.mockRejectedValue(new TokenRefreshError('network'));

    await expect(requireAuth()).rejects.toThrow('process.exit');
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('logs refresh error message on TokenRefreshError', async () => {
    mockedGetValidToken.mockRejectedValue(new TokenRefreshError('network'));

    await expect(requireAuth()).rejects.toThrow('process.exit');
    expect(mockedLogError).toHaveBeenCalledWith(
      expect.stringContaining('network'),
    );
  });
});
