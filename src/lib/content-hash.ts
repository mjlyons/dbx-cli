import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

const BLOCK_SIZE = 4 * 1024 * 1024; // 4 MiB

/**
 * Compute the Dropbox content hash from an in-memory buffer.
 *
 * Same algorithm as the file-based variant but avoids a second disk read
 * when the file content is already in memory.
 */
export function computeDropboxContentHashFromBuffer(data: Buffer): string {
  const blockHashes: Buffer[] = [];
  for (let i = 0; i < data.length; i += BLOCK_SIZE) {
    const block = data.subarray(i, i + BLOCK_SIZE);
    blockHashes.push(createHash('sha256').update(block).digest());
  }

  if (blockHashes.length === 0) {
    // Empty buffer: hash of zero-length input
    return createHash('sha256').update(Buffer.alloc(0)).digest('hex');
  }

  const concatenated = Buffer.concat(blockHashes);
  return createHash('sha256').update(concatenated).digest('hex');
}

/**
 * Compute the Dropbox content hash for a file.
 *
 * Algorithm: Split file into 4 MiB blocks. SHA-256 each block.
 * Concatenate the raw digests. SHA-256 the concatenation.
 * Returns a 64-character hex string.
 */
export async function computeDropboxContentHash(filePath: string): Promise<string> {
  const blockHashes: Buffer[] = [];
  let currentBlock = Buffer.alloc(0);

  for await (const chunk of createReadStream(filePath)) {
    let offset = 0;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    while (offset < buf.length) {
      const remaining = BLOCK_SIZE - currentBlock.length;
      const slice = buf.subarray(offset, offset + remaining);
      currentBlock = Buffer.concat([currentBlock, slice]);
      offset += slice.length;

      if (currentBlock.length === BLOCK_SIZE) {
        blockHashes.push(createHash('sha256').update(currentBlock).digest());
        currentBlock = Buffer.alloc(0);
      }
    }
  }

  if (currentBlock.length > 0) {
    blockHashes.push(createHash('sha256').update(currentBlock).digest());
  }

  const concatenated = Buffer.concat(blockHashes);
  return createHash('sha256').update(concatenated).digest('hex');
}
