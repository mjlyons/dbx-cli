import { Command } from 'commander';
import { deleteCredentials } from '../lib/config.js';
import { logError } from '../lib/logger.js';

/** Register the 'logout' command on the given Commander program. */
export function registerLogoutCommand(program: Command): void {
  program
    .command('logout')
    .description('Remove stored Dropbox credentials')
    .action(async () => {
      try {
        await deleteCredentials();
        console.error('Logged out.');
      } catch (error) {
        logError((error as Error).message);
        process.exit(1);
      }
    });
}
