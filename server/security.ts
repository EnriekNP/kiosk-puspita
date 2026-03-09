import { Express } from 'express';

export function applySecurityHeaders(app: Express) {
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    // Allow QR scanner camera on same-origin kiosk page.
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    next();
  });
}

export function applyHttpsRedirect(app: Express) {
  if (process.env.NODE_ENV !== 'production' || process.env.ENFORCE_HTTPS !== 'true') {
    return;
  }

  app.use((req, res, next) => {
    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isSecure) return next();
    return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
  });
}
