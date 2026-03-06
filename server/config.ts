import crypto from 'crypto';

export const PORT = Number(process.env.PORT || 3000);
export const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
export const SESSION_TTL_SECONDS = Number(process.env.SESSION_TTL_SECONDS || 8 * 60 * 60);

export function warnIfUsingEphemeralSecret() {
  if (!process.env.SESSION_SECRET) {
    console.warn('SESSION_SECRET is not set. Generated ephemeral secret for this runtime.');
  }
}
