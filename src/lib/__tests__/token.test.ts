import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../config.js', () => ({
  readCredentials: vi.fn(),
  writeCredentials: vi.fn(),
}));

vi.mock('../oauth.js', () => ({
  refreshAccessToken: vi.fn(),
  CLIENT_ID: 'test-client-id',
}));

import { getValidToken, AuthRequiredError, TokenRefreshError } from '../token.js';
import { readCredentials, writeCredentials } from '../config.js';
import { refreshAccessToken } from '../oauth.js';

const mockedReadCredentials = vi.mocked(readCredentials);
const mockedWriteCredentials = vi.mocked(writeCredentials);
const mockedRefreshAccessToken = vi.mocked(refreshAccessToken);

const FUTURE_EXPIRY = Date.now() + 60 * 60 * 1000; // 1 hour from now
const NEAR_EXPIRY = Date.now() + 2 * 60 * 1000; // 2 minutes from now (within 5-min buffer)

const validCredentials = {
  accessToken: 'old-token',
  refreshToken: 'refresh-123',
  expiresAt: FUTURE_EXPIRY,
};

const expiringCredentials = {
  accessToken: 'old-token',
  refreshToken: 'refresh-123',
  expiresAt: NEAR_EXPIRY,
};

describe('getValidToken', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('throws AuthRequiredError when credentials are null', async () => {
    mockedReadCredentials.mockResolvedValue(null);
    await expect(getValidToken()).rejects.toThrow(AuthRequiredError);
  });

  it('returns existing access token when not within expiry buffer', async () => {
    mockedReadCredentials.mockResolvedValue(validCredentials);
    const token = await getValidToken();
    expect(token).toBe('old-token');
    expect(mockedRefreshAccessToken).not.toHaveBeenCalled();
  });

  it('refreshes token when within 5-minute expiry buffer', async () => {
    mockedReadCredentials.mockResolvedValue(expiringCredentials);
    mockedRefreshAccessToken.mockResolvedValue({
      access_token: 'new-token',
      expires_in: 14400,
    });

    const token = await getValidToken();
    expect(token).toBe('new-token');
    expect(mockedRefreshAccessToken).toHaveBeenCalledWith('refresh-123', 'test-client-id');
  });

  it('persists updated credentials after successful refresh', async () => {
    mockedReadCredentials.mockResolvedValue(expiringCredentials);
    mockedRefreshAccessToken.mockResolvedValue({
      access_token: 'new-token',
      expires_in: 14400,
    });

    await getValidToken();

    expect(mockedWriteCredentials).toHaveBeenCalledWith(
      expect.objectContaining({
        accessToken: 'new-token',
        refreshToken: 'refresh-123',
      }),
    );
  });

  it('throws AuthRequiredError when refresh returns invalid_grant', async () => {
    mockedReadCredentials.mockResolvedValue(expiringCredentials);
    mockedRefreshAccessToken.mockRejectedValue(new AuthRequiredError());

    await expect(getValidToken()).rejects.toThrow(AuthRequiredError);
  });

  it('throws TokenRefreshError on transient refresh failure', async () => {
    mockedReadCredentials.mockResolvedValue(expiringCredentials);
    mockedRefreshAccessToken.mockRejectedValue(
      new TokenRefreshError('Refresh failed: 500'),
    );

    await expect(getValidToken()).rejects.toThrow(TokenRefreshError);
  });
});

describe('AuthRequiredError', () => {
  it('has name AuthRequiredError', () => {
    const error = new AuthRequiredError();
    expect(error.name).toBe('AuthRequiredError');
  });

  it('includes re-auth instruction in message', () => {
    const error = new AuthRequiredError();
    expect(error.message).toContain('dbx-cli auth');
  });
});

describe('TokenRefreshError', () => {
  it('has name TokenRefreshError', () => {
    const error = new TokenRefreshError('test message');
    expect(error.name).toBe('TokenRefreshError');
  });

  it('preserves the provided message', () => {
    const error = new TokenRefreshError('Refresh failed: 500');
    expect(error.message).toBe('Refresh failed: 500');
  });
});
