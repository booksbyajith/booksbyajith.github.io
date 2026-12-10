import { defineSecret, defineString } from 'firebase-functions/params';
import { REGION } from './shared/constants.js';

export { REGION };

export const SITE_URL = defineString('SITE_URL', { default: '' });
export const ALLOWED_ORIGINS = defineString('ALLOWED_ORIGINS', { default: '' });
export const STORAGE_BUCKET = defineString('STORAGE_BUCKET', { default: '' });

// Five secrets in all: Secret Manager bills each stored secret beyond the first six.
// Related values are bundled as JSON so the count stays inside that free allowance.
/** JSON {host, port, user, pass, from} */
export const SMTP = defineSecret('SMTP');
export const TEAM_EMAILS = defineSecret('TEAM_EMAILS');
export const HASH_SALT = defineSecret('HASH_SALT');
/** JSON {token, chatId}, or "disabled" */
export const TELEGRAM = defineSecret('TELEGRAM');
/** JSON {token, phoneNumberId}, or "disabled" */
export const WHATSAPP = defineSecret('WHATSAPP');

export const SMTP_SECRETS = [SMTP];
export const ALL_SECRETS = [SMTP, TEAM_EMAILS, HASH_SALT, TELEGRAM, WHATSAPP];

/** Reads a JSON-bundle secret as string fields; anything unreadable (e.g. "disabled") gives {}. */
export function secretFields(p: { value(): string }): Record<string, string> {
  try {
    const o: unknown = JSON.parse(p.value());
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    return Object.fromEntries(
      Object.entries(o as Record<string, unknown>).map(([k, v]) => [k, v == null ? '' : String(v)]),
    );
  } catch {
    return {};
  }
}

export function isEmulator(): boolean {
  return process.env.FUNCTIONS_EMULATOR === 'true';
}

/** An optional secret is off when empty or the literal "disabled". */
export function isSet(value: string | undefined | null): value is string {
  return !!value && value.trim() !== '' && value.trim().toLowerCase() !== 'disabled';
}

/**
 * CORS origins for callables, read once at load time from the deployed .env.
 * The emulator allows any origin. Protection does not rely on CORS: App Check and rules do.
 */
export function corsOrigins(): string[] | boolean {
  if (isEmulator()) return true;
  const list = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length ? list : true;
}

export const PUBLIC_CALLABLE = {
  region: REGION,
  invoker: 'public' as const,
  enforceAppCheck: true,
  maxInstances: 10,
  memory: '256MiB' as const,
} as const;

export const ADMIN_CALLABLE = {
  region: REGION,
  invoker: 'public' as const,
  enforceAppCheck: true,
  maxInstances: 10,
  memory: '256MiB' as const,
} as const;
