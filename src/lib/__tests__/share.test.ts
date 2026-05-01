import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../token.js', () => ({
  getValidToken: vi.fn(),
}));

import { createSharedLink } from '../share.js';
import { getValidToken } from '../token.js';
import { DropboxApiError } from '../errors.js';

const mockedGetValidToken = vi.mocked(getValidToken);

const SUCCESSFUL_SHARE_RESPONSE = {
  url: 'https://www.dropbox.com/s/abc123/test.txt?dl=0',
  id: 'id:shared-link-id',
  path_lower: '/share-link/test.txt',
};

/** Extract the parsed JSON body from the most recent fetch call. */
function parseFetchBody(): Record<string, unknown> {
  const fetchMock = vi.mocked(fetch);
  const [, fetchOptions] = fetchMock.mock.calls[0];
  return JSON.parse(fetchOptions!.body as string) as Record<string, unknown>;
}

describe('createSharedLink', () => {
  beforeEach(() => {
    vi.restoreAllMocks();

    mockedGetValidToken.mockResolvedValue('test-token');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(SUCCESSFUL_SHARE_RESPONSE),
      }),
    );
  });

  it('sends access: viewer in settings', async () => {
    await createSharedLink('/share-link/test.txt');

    const body = parseFetchBody();
    const settings = body.settings as Record<string, unknown>;

    expect(settings.access).toBe('viewer');
  });

  it('omits audience from settings when not provided', async () => {
    await createSharedLink('/share-link/test.txt');

    const body = parseFetchBody();
    const settings = body.settings as Record<string, unknown>;

    expect(settings).not.toHaveProperty('audience');
  });

  it('maps anyone to public audience', async () => {
    await createSharedLink('/share-link/test.txt', 'anyone');

    const body = parseFetchBody();
    const settings = body.settings as Record<string, unknown>;

    expect(settings.audience).toBe('public');
  });

  it('maps team to team audience', async () => {
    await createSharedLink('/share-link/test.txt', 'team');

    const body = parseFetchBody();
    const settings = body.settings as Record<string, unknown>;

    expect(settings.audience).toBe('team');
  });

  it('maps invite-only to no_one audience', async () => {
    await createSharedLink('/share-link/test.txt', 'invite-only');

    const body = parseFetchBody();
    const settings = body.settings as Record<string, unknown>;

    expect(settings.audience).toBe('no_one');
  });

  it('returns ShareResult on success', async () => {
    const result = await createSharedLink('/share-link/test.txt');

    expect(result).toEqual({
      url: 'https://www.dropbox.com/s/abc123/test.txt?dl=0',
      id: 'id:shared-link-id',
      pathLower: '/share-link/test.txt',
    });
  });

  it('throws DropboxApiError on non-ok response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        text: () => Promise.resolve(JSON.stringify({ error: { '.tag': 'settings_error' } })),
      }),
    );

    await expect(
      createSharedLink('/share-link/test.txt'),
    ).rejects.toThrow(DropboxApiError);
  });
});
