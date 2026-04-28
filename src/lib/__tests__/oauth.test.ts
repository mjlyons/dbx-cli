import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import http from 'node:http';
import {
  generatePkceParams,
  buildAuthorizationUrl,
  waitForAuthCode,
  exchangeCodeForTokens,
  refreshAccessToken,
  TOKEN_URL,
} from '../oauth.js';
import { AuthRequiredError, TokenRefreshError } from '../token.js';

describe('generatePkceParams', () => {
  it('produces a 43-character base64url code verifier', () => {
    const { codeVerifier } = generatePkceParams();
    expect(codeVerifier).toHaveLength(43);
    // base64url alphabet: A-Z, a-z, 0-9, -, _
    expect(codeVerifier).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('produces a code challenge that is SHA-256 base64url of the verifier', () => {
    const { codeVerifier, codeChallenge } = generatePkceParams();
    const expectedChallenge = createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');
    expect(codeChallenge).toBe(expectedChallenge);
  });
});

describe('buildAuthorizationUrl', () => {
  const baseParams = {
    clientId: 'test-client-id',
    redirectUri: 'http://localhost:12345/callback',
    codeChallenge: 'test-challenge',
  };

  it('includes client_id in query parameters', () => {
    const url = buildAuthorizationUrl(baseParams);
    const parsed = new URL(url);
    expect(parsed.searchParams.get('client_id')).toBe('test-client-id');
  });

  it('includes response_type=code', () => {
    const url = buildAuthorizationUrl(baseParams);
    const parsed = new URL(url);
    expect(parsed.searchParams.get('response_type')).toBe('code');
  });

  it('includes token_access_type=offline', () => {
    const url = buildAuthorizationUrl(baseParams);
    const parsed = new URL(url);
    expect(parsed.searchParams.get('token_access_type')).toBe('offline');
  });

  it('includes code_challenge_method=S256', () => {
    const url = buildAuthorizationUrl(baseParams);
    const parsed = new URL(url);
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256');
  });

  it('includes the provided redirect_uri', () => {
    const url = buildAuthorizationUrl(baseParams);
    const parsed = new URL(url);
    expect(parsed.searchParams.get('redirect_uri')).toBe(
      'http://localhost:12345/callback',
    );
  });
});

describe('waitForAuthCode', () => {
  it('resolves with auth code from callback query string', async () => {
    const KNOWN_PORT = 18923;
    const codePromise = waitForAuthCode(KNOWN_PORT, 5000);
    await new Promise((r) => setTimeout(r, 100));

    await fetch(
      `http://localhost:${KNOWN_PORT}/callback?code=test-auth-code-123`,
    );
    const code = await codePromise;
    expect(code).toBe('test-auth-code-123');
  });

  it('rejects when callback contains error parameter', async () => {
    const KNOWN_PORT = 18924;
    // Attach rejection handler immediately to avoid unhandled rejection warning
    const codePromise = waitForAuthCode(KNOWN_PORT, 5000);
    const rejectionPromise = codePromise.catch((err: unknown) => err);
    await new Promise((r) => setTimeout(r, 100));

    await fetch(
      `http://localhost:${KNOWN_PORT}/callback?error=access_denied`,
    ).catch(() => {});
    const error = await rejectionPromise;
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/access_denied/);
  });

  it('rejects after timeout expires', async () => {
    const SHORT_TIMEOUT_MS = 200;
    const KNOWN_PORT = 18925;
    const codePromise = waitForAuthCode(KNOWN_PORT, SHORT_TIMEOUT_MS);
    await expect(codePromise).rejects.toThrow(/timed out/i);
  });
});

describe('exchangeCodeForTokens', () => {
  let mockedFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockedFetch = vi.fn();
    vi.stubGlobal('fetch', mockedFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('POSTs to token URL with authorization_code grant type', async () => {
    const mockResponse = {
      access_token: 'at',
      token_type: 'bearer',
      expires_in: 14400,
      refresh_token: 'rt',
      scope: 'files.content.write',
      account_id: 'dbid:abc',
      uid: '123',
    };
    mockedFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    });

    await exchangeCodeForTokens('code123', 'verifier123', 'http://localhost:1234/callback', 'client-id');

    expect(mockedFetch).toHaveBeenCalledWith(TOKEN_URL, expect.objectContaining({
      method: 'POST',
    }));
    const callBody = mockedFetch.mock.calls[0][1].body;
    const params = new URLSearchParams(callBody);
    expect(params.get('grant_type')).toBe('authorization_code');
    expect(params.get('code')).toBe('code123');
    expect(params.get('code_verifier')).toBe('verifier123');
    expect(params.get('client_id')).toBe('client-id');
  });

  it('returns parsed token response on success', async () => {
    const mockResponse = {
      access_token: 'at',
      token_type: 'bearer',
      expires_in: 14400,
      refresh_token: 'rt',
      scope: 'files.content.write',
      account_id: 'dbid:abc',
      uid: '123',
    };
    mockedFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    });

    const result = await exchangeCodeForTokens('code', 'verifier', 'http://localhost:1234/callback', 'cid');
    expect(result.access_token).toBe('at');
    expect(result.refresh_token).toBe('rt');
    expect(result.expires_in).toBe(14400);
  });

  it('throws on non-ok HTTP response', async () => {
    mockedFetch.mockResolvedValue({
      ok: false,
      status: 400,
      text: () => Promise.resolve('Bad Request'),
    });

    await expect(
      exchangeCodeForTokens('code', 'verifier', 'http://localhost:1234/callback', 'cid'),
    ).rejects.toThrow(/400/);
  });
});

describe('refreshAccessToken', () => {
  let mockedFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockedFetch = vi.fn();
    vi.stubGlobal('fetch', mockedFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('POSTs refresh_token grant type to token URL', async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ access_token: 'new-at', expires_in: 14400 }),
    });

    await refreshAccessToken('rt-123', 'client-id');

    const callBody = mockedFetch.mock.calls[0][1].body;
    const params = new URLSearchParams(callBody);
    expect(params.get('grant_type')).toBe('refresh_token');
    expect(params.get('refresh_token')).toBe('rt-123');
    expect(params.get('client_id')).toBe('client-id');
  });

  it('throws AuthRequiredError on 400 invalid_grant response', async () => {
    mockedFetch.mockResolvedValue({
      ok: false,
      status: 400,
      json: () => Promise.resolve({ error: 'invalid_grant' }),
    });

    await expect(refreshAccessToken('rt', 'cid')).rejects.toThrow(AuthRequiredError);
  });

  it('throws TokenRefreshError on other non-ok responses', async () => {
    mockedFetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: 'server_error' }),
    });

    await expect(refreshAccessToken('rt', 'cid')).rejects.toThrow(TokenRefreshError);
  });
});
