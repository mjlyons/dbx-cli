import { Command } from 'commander';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createInterface } from 'node:readline';
import open from 'open';
import {
  generatePkceParams,
  buildAuthorizationUrl,
  waitForAuthCode,
  exchangeCodeForTokens,
  CLIENT_ID,
} from '../lib/oauth.js';
import { ensureConfigDir, writeCredentials } from '../lib/config.js';
import { logError } from '../lib/logger.js';
import type { Credentials } from '../types/index.js';

/** 2-minute timeout for authorization flows (D-05). */
const AUTH_TIMEOUT_MS = 120_000;

/** Prompt the user to paste an authorization code from the terminal. */
function promptForAuthCode(): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  return new Promise((resolve) => {
    rl.question('Enter the authorization code: ', (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

/** Register the 'auth' subcommand on the given Commander program. */
export function registerAuthCommand(program: Command): void {
  program
    .command('auth')
    .description('Authenticate with Dropbox')
    .option('--manual', 'Manually paste authorization code (for headless environments)')
    .action(async (options: { manual?: boolean }) => {
      try {
        const { codeVerifier, codeChallenge } = generatePkceParams();

        let code: string;
        let redirectUri: string;

        if (options.manual) {
          redirectUri = 'http://localhost:1/callback';
          const authUrl = buildAuthorizationUrl({ clientId: CLIENT_ID, redirectUri, codeChallenge });

          console.error('Open this URL in your browser:');
          console.error(authUrl);
          console.error('');
          console.error('After authorizing, copy the code from the redirected URL');
          console.error('(it appears after "?code=" in the address bar)');

          code = await promptForAuthCode();
        } else {
          // Discover a free port for the callback server
          const server = createServer();
          await new Promise<void>((resolve) => server.listen(0, resolve));
          const port = (server.address() as AddressInfo).port;
          server.close();
          await new Promise<void>((resolve) => server.on('close', resolve));

          redirectUri = `http://localhost:${port}/callback`;
          const authUrl = buildAuthorizationUrl({ clientId: CLIENT_ID, redirectUri, codeChallenge });

          console.error('Opening browser for Dropbox authorization...');
          console.error(`If the browser doesn't open, visit: ${authUrl}`);

          const codePromise = waitForAuthCode(port, AUTH_TIMEOUT_MS);
          await open(authUrl);
          code = await codePromise;
        }

        const tokenResponse = await exchangeCodeForTokens(code, codeVerifier, redirectUri, CLIENT_ID);

        const credentials: Credentials = {
          accessToken: tokenResponse.access_token,
          refreshToken: tokenResponse.refresh_token,
          expiresAt: Date.now() + tokenResponse.expires_in * 1000,
        };

        await ensureConfigDir();
        await writeCredentials(credentials);

        console.error('Authentication successful! Credentials saved.');
      } catch (error) {
        logError((error as Error).message);
        process.exit(1);
      }
    });
}
