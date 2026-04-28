export interface Credentials {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface OAuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
  account_id: string;
  uid: string;
}

/** Audience options for the --audience CLI flag. */
export type AudienceOption = 'anyone' | 'team' | 'invite-only';

/** Maps CLI audience values to Dropbox API audience values. */
export const AUDIENCE_MAP: Record<AudienceOption, string> = {
  'anyone': 'public',
  'team': 'team',
  'invite-only': 'no_one',
};

/** Entry in the static error catalog. */
export interface ErrorCatalogEntry {
  message: string;
  exitCode: number;
}

/** Result from the Dropbox /2/files/upload endpoint. */
export interface UploadResult {
  /** Opaque Dropbox file ID, e.g. "id:abc123". */
  id: string;
  /** Display path in the app folder, e.g. "/share-link/photo.png". */
  pathDisplay: string;
  /** Dropbox content hash hex string. */
  contentHash: string;
  /** Filename as stored by Dropbox (may be renamed). */
  name: string;
  /** File size in bytes. */
  size: number;
}

/** Result from the Dropbox sharing/create_shared_link_with_settings endpoint. */
export interface ShareResult {
  /** The shared link URL. */
  url: string;
  /** Opaque shared link ID. */
  id: string;
  /** Lowercase path in the app folder. */
  pathLower: string;
}

/** JSON output shape for `create-shared-link --json` (per D-09, D-10). */
export interface CreateSharedLinkJsonOutput {
  /** The shared link URL. */
  url: string;
  /** Path in app folder, e.g. "/share-link/photo.png". */
  dropbox_path: string;
  /** Opaque Dropbox file ID, e.g. "id:abc123". */
  file_id: string;
}
