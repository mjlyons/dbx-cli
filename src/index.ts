#!/usr/bin/env node

import { Command } from 'commander';
import { registerAuthCommand } from './commands/auth.js';
import { registerCreateSharedLinkCommand } from './commands/create-shared-link.js';
import { registerLogoutCommand } from './commands/logout.js';
import { ensureConfigDir } from './lib/config.js';

const program = new Command();

program
  .name('dbx-cli')
  .description('Dropbox CLI for creating shared view links')
  .version('0.1.0');

program.hook('preAction', async () => {
  await ensureConfigDir();
});

registerAuthCommand(program);
registerCreateSharedLinkCommand(program);
registerLogoutCommand(program);

program.parse();
