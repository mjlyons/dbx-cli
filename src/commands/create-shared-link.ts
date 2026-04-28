import { Command } from 'commander';
import { resolve } from 'node:path';
import { requireAuth } from '../lib/auth-guard.js';
import { uploadFile } from '../lib/upload.js';
import { createSharedLink } from '../lib/share.js';
import { FileTooLargeError, DropboxApiError } from '../lib/errors.js';
import { logError, logInfo } from '../lib/logger.js';
import type { AudienceOption, CreateSharedLinkJsonOutput } from '../types/index.js';

const VALID_AUDIENCES = ['anyone', 'team', 'invite-only'] as const;

/** Register the 'create-shared-link' subcommand on the given Commander program. */
export function registerCreateSharedLinkCommand(program: Command): void {
  program
    .command('create-shared-link')
    .description('Upload a file and create a view-only shared link')
    .argument('<file-path>', 'local file to upload and share')
    .option('--audience <value>', 'link audience: anyone, team, or invite-only')
    .option('--json', 'output structured JSON instead of plain URL', false)
    .option('--raw', 'output a direct-access URL instead of preview URL', false)
    .action(async (filePath: string, options: { audience?: string; json: boolean; raw: boolean }) => {
      try {
        if (options.audience && !VALID_AUDIENCES.includes(options.audience as AudienceOption)) {
          logError(`Invalid audience '${options.audience}'. Valid values: ${VALID_AUDIENCES.join(', ')}`);
          process.exit(1);
        }
        const audience = options.audience as AudienceOption | undefined;

        await requireAuth();

        const resolvedPath = resolve(filePath);

        const isTTY = process.stderr.isTTY ?? false;
        let lastReportedPercent = -1;

        const onProgress = (bytesRead: number, totalBytes: number): void => {
          const percent = totalBytes === 0 ? 100 : Math.round((bytesRead / totalBytes) * 100);
          const filename = resolvedPath.split('/').pop() ?? filePath;
          if (isTTY) {
            process.stderr.write(`\r[info] Uploading ${filename}... ${percent}%`);
            if (percent === 100) {
              process.stderr.write('\n');
            }
          } else {
            if (percent % 25 === 0 && percent !== lastReportedPercent) {
              logInfo(`Uploading ${filename}... ${percent}%`);
            }
          }
          lastReportedPercent = percent;
        };

        const uploadResult = await uploadFile(resolvedPath, onProgress);

        const shareResult = await createSharedLink(uploadResult.pathDisplay, audience);

        // Apply --raw transformation (D-01): replace preview param with direct-access param
        const outputUrl = options.raw
          ? shareResult.url.replace('dl=0', 'raw=1')
          : shareResult.url;

        if (options.json) {
          const output: CreateSharedLinkJsonOutput = {
            url: outputUrl,
            dropbox_path: uploadResult.pathDisplay,
            file_id: uploadResult.id,
          };
          process.stdout.write(JSON.stringify(output, null, 2) + '\n');
        } else {
          process.stdout.write(outputUrl + '\n');
        }
      } catch (error) {
        if (error instanceof FileTooLargeError) {
          logError(error.message);
          process.exit(1);
        }
        if (error instanceof DropboxApiError) {
          logError(error.message);
          process.exit(1);
        }
        logError((error as Error).message ?? 'An unexpected error occurred.');
        process.exit(1);
      }
    });
}
