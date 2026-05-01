import { getValidToken } from './token.js';
import { DropboxApiError } from './errors.js';
import type { AudienceOption, ShareResult } from '../types/index.js';
import { AUDIENCE_MAP } from '../types/index.js';

const SHARE_URL =
  'https://api.dropboxapi.com/2/sharing/create_shared_link_with_settings';

/**
 * Create a view-only shared link for a file already in the Dropbox app folder.
 *
 * When audience is omitted, Dropbox uses the account-level default (D-07).
 * Audience values are mapped via AUDIENCE_MAP (D-06).
 */
export async function createSharedLink(
  dropboxPath: string,
  audience?: AudienceOption,
): Promise<ShareResult> {
  // 1. Get auth token
  const token = await getValidToken();

  // 2. Build settings (SHARE-01, SHARE-03, SHARE-04, D-06, D-07)
  const settings: Record<string, unknown> = {
    access: 'viewer',
    allow_download: true,
  };

  if (audience) {
    settings.audience = AUDIENCE_MAP[audience];
  }

  // 3. Build request body
  const body = {
    path: dropboxPath,
    settings,
  };

  // 4. Make share request
  const response = await fetch(SHARE_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  // 5. Handle errors
  if (!response.ok) {
    const rawText = await response.text();
    let errorBody: Record<string, unknown> = {};
    try { errorBody = JSON.parse(rawText); } catch { /* not JSON */ }

    throw new DropboxApiError('share', errorBody, response.status, rawText);
  }

  // 6. Parse and validate success response
  const result = (await response.json()) as Record<string, unknown>;

  const url = result.url;
  const id = result.id;
  const pathLower = result.path_lower;

  if (
    typeof url !== 'string' ||
    typeof id !== 'string' ||
    typeof pathLower !== 'string'
  ) {
    throw new Error('Unexpected response shape from Dropbox sharing API');
  }

  return { url, id, pathLower };
}
