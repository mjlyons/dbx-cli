import { readCredentials, writeCredentials } from './config.js';
import { refreshAccessToken, CLIENT_ID } from './oauth.js';

const EXPIRY_BUFFER_MS = 5 * 60 * 1000;

/** Error thrown when authentication is expired or revoked. */
export class AuthRequiredError extends Error {
  constructor() {
    super("Authentication expired or revoked. Run 'dbx-cli auth' to reconnect.");
    this.name = 'AuthRequiredError';
  }
}

/** Error thrown on transient token refresh failures. */
export class TokenRefreshError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TokenRefreshError';
  }
}

/** Read credentials, refresh if expiring, return a valid access token. */
export async function getValidToken(): Promise<string> {
  const credentials = await readCredentials();
  if (!credentials) {
    throw new AuthRequiredError();
  }

  const tokenIsExpiring = credentials.expiresAt - Date.now() < EXPIRY_BUFFER_MS;
  if (!tokenIsExpiring) {
    return credentials.accessToken;
  }

  // Attempt refresh -- let AuthRequiredError and TokenRefreshError propagate (D-08)
  const refreshResult = await refreshAccessToken(credentials.refreshToken, CLIENT_ID);
  const updatedCredentials = {
    ...credentials,
    accessToken: refreshResult.access_token,
    expiresAt: Date.now() + refreshResult.expires_in * 1000,
  };
  await writeCredentials(updatedCredentials);
  return updatedCredentials.accessToken;
}
