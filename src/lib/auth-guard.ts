import { getValidToken, AuthRequiredError, TokenRefreshError } from './token.js';
import { logError } from './logger.js';

/** Ensure valid credentials exist, refreshing if needed. Exits with actionable error on failure. */
export async function requireAuth(): Promise<void> {
  try {
    await getValidToken();
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      logError("Not authenticated. Run 'dbx-cli auth' to connect your Dropbox account.");
      process.exit(1);
    }
    if (error instanceof TokenRefreshError) {
      logError(`Token refresh failed: ${error.message}`);
      process.exit(1);
    }
    throw error;
  }
}
