import { randomBytes, createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { OAuthTokenResponse } from '../types/index.js';
import { AuthRequiredError, TokenRefreshError } from './token.js';
import { CLIENT_ID } from './client-id.js';

/** App key injected at build time from .env (PKCE public clients have no client secret, D-09). */
export { CLIENT_ID };
export const AUTHORIZE_URL = 'https://www.dropbox.com/oauth2/authorize';
export const TOKEN_URL = 'https://api.dropboxapi.com/oauth2/token';
export const CALLBACK_PORT = 8085;

/** Generate a cryptographically random PKCE code_verifier (43 base64url chars from 32 random bytes). */
function generateCodeVerifier(): string {
  return randomBytes(32).toString('base64url');
}

/** Derive a PKCE code_challenge as the SHA-256 base64url digest of the verifier. */
function generateCodeChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

/** Generate PKCE code_verifier and code_challenge pair. */
export function generatePkceParams(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);
  return { codeVerifier, codeChallenge };
}

/** Build the Dropbox OAuth authorization URL with PKCE parameters. */
export function buildAuthorizationUrl(params: {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
}): string {
  const searchParams = new URLSearchParams({
    client_id: params.clientId,
    response_type: 'code',
    token_access_type: 'offline',
    code_challenge: params.codeChallenge,
    code_challenge_method: 'S256',
    redirect_uri: params.redirectUri,
  });
  return `${AUTHORIZE_URL}?${searchParams.toString()}`;
}

/** Start a temporary localhost server to capture the OAuth callback code. */
export function waitForAuthCode(port: number, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url!, `http://localhost:${port}`);
      const code = url.searchParams.get('code');
      const error = url.searchParams.get('error');

      if (error) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><h1>Authorization failed</h1></body></html>');
        server.close();
        reject(new Error(`Authorization denied: ${error}`));
        return;
      }

      if (code) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(
          '<html><body><h1>Authorization successful! You can close this tab.</h1></body></html>',
        );
        server.close();
        resolve(code);
      }
    });

    server.listen(port, '127.0.0.1');

    const timeout = setTimeout(() => {
      server.close();
      reject(
        new Error(
          'Authorization timed out. Try again or use --manual flag.',
        ),
      );
    }, timeoutMs);

    server.on('close', () => clearTimeout(timeout));
  });
}

/** Exchange an authorization code for OAuth tokens. */
export async function exchangeCodeForTokens(
  code: string,
  codeVerifier: string,
  redirectUri: string,
  clientId: string,
): Promise<OAuthTokenResponse> {
  const params = new URLSearchParams({
    code,
    grant_type: 'authorization_code',
    client_id: clientId,
    code_verifier: codeVerifier,
    redirect_uri: redirectUri,
  });

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Token exchange failed: ${response.status} ${errorBody}`);
  }

  return response.json() as Promise<OAuthTokenResponse>;
}

/** Refresh an access token using a refresh token. */
export async function refreshAccessToken(
  refreshToken: string,
  clientId: string,
): Promise<{ access_token: string; expires_in: number }> {
  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
  });

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    const errorTag = (errorBody as Record<string, unknown>).error;

    if (response.status === 400 && errorTag === 'invalid_grant') {
      throw new AuthRequiredError();
    }
    throw new TokenRefreshError(`Refresh failed: ${response.status}`);
  }

  return response.json() as Promise<{ access_token: string; expires_in: number }>;
}
