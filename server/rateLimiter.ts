import { Request, RequestHandler } from 'express';

function getClientKey(req: Request, prefix: string) {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.ip || 'unknown';

  return `${prefix}:${ip}`;
}

export function createRateLimiter({
  windowMs,
  max,
  prefix
}: {
  windowMs: number;
  max: number;
  prefix: string;
}): RequestHandler {
  const store = new Map<string, { count: number; resetAt: number }>();

  return (req, res, next) => {
    const key = getClientKey(req, prefix);
    const now = Date.now();
    const current = store.get(key);

    if (!current || current.resetAt < now) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (current.count >= max) {
      const retryAfter = Math.ceil((current.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ success: false, message: 'Too many requests' });
    }

    current.count += 1;
    store.set(key, current);
    next();
  };
}

export const apiLimiter = createRateLimiter({ windowMs: 60_000, max: 180, prefix: 'api' });
export const loginLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 10, prefix: 'login' });
export const uploadLimiter = createRateLimiter({ windowMs: 60_000, max: 20, prefix: 'upload' });
