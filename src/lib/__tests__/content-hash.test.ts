import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { computeDropboxContentHash } from '../content-hash.js';

const BLOCK_SIZE = 4 * 1024 * 1024;

/** Compute expected Dropbox content hash for a given buffer using the block algorithm. */
function expectedDropboxHash(data: Buffer): string {
  const blockHashes: Buffer[] = [];
  for (let i = 0; i < data.length; i += BLOCK_SIZE) {
    const block = data.subarray(i, i + BLOCK_SIZE);
    blockHashes.push(createHash('sha256').update(block).digest());
  }
  if (blockHashes.length === 0) {
    return createHash('sha256').update(Buffer.alloc(0)).digest('hex');
  }
  return createHash('sha256').update(Buffer.concat(blockHashes)).digest('hex');
}

describe('computeDropboxContentHash', () => {
  let tmpDir: string;

  beforeAll(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'dbx-hash-'));
  });

  afterAll(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('hashes an empty file', async () => {
    const filePath = join(tmpDir, 'empty.bin');
    writeFileSync(filePath, Buffer.alloc(0));
    const result = await computeDropboxContentHash(filePath);
    expect(result).toBe(expectedDropboxHash(Buffer.alloc(0)));
  });

  it('hashes a small file under 4 MiB', async () => {
    const content = Buffer.from('hello');
    const filePath = join(tmpDir, 'small.bin');
    writeFileSync(filePath, content);
    const result = await computeDropboxContentHash(filePath);
    expect(result).toBe(expectedDropboxHash(content));
  });

  it('hashes a file exactly 4 MiB', async () => {
    const content = Buffer.alloc(BLOCK_SIZE, 0x42);
    const filePath = join(tmpDir, 'exact-block.bin');
    writeFileSync(filePath, content);
    const result = await computeDropboxContentHash(filePath);
    expect(result).toBe(expectedDropboxHash(content));
  });

  it('hashes a file larger than one block', async () => {
    const content = Buffer.alloc(BLOCK_SIZE + 1, 0x42);
    const filePath = join(tmpDir, 'multi-block.bin');
    writeFileSync(filePath, content);
    const result = await computeDropboxContentHash(filePath);
    expect(result).toBe(expectedDropboxHash(content));
  });
});
