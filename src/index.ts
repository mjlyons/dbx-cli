#!/usr/bin/env node

import { Command } from 'commander';
import { createRequire } from 'node:module';
import { registerAuthCommand } from './commands/auth.js';
import { registerCreateSharedLinkCommand } from './commands/create-shared-link.js';
import { registerLogoutCommand } from './commands/logout.js';
import { ensureConfigDir } from './lib/config.js';

const { version } = createRequire(import.meta.url)('../package.json') as { version: string };

const program = new Command();

program
  .name('dbx-cli')
  .description('Dropbox CLI for creating shared view links')
  .version(version);

program.hook('preAction', async () => {
  await ensureConfigDir();
});

registerAuthCommand(program);
registerCreateSharedLinkCommand(program);
registerLogoutCommand(program);

program.parse();
