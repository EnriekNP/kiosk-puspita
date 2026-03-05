import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { initDb } from './db.js';
import { PORT, warnIfUsingEphemeralSecret } from './server/config.js';
import { authenticate } from './server/auth.js';
import { apiLimiter } from './server/rateLimiter.js';
import { applyHttpsRedirect, applySecurityHeaders } from './server/security.js';
import { createAdminRouter } from './server/routes/adminRoutes.js';
import { registerPublicRoutes } from './server/routes/publicRoutes.js';
import { ensureUploadDir, serveUploadedFile } from './server/upload.js';

dotenv.config();

warnIfUsingEphemeralSecret();
initDb();
ensureUploadDir();

async function startServer() {
  const app = express();

  app.set('trust proxy', true);
  applySecurityHeaders(app);
  applyHttpsRedirect(app);

  app.use(express.json({ limit: '1mb' }));
  app.use('/api', apiLimiter);

  app.get('/uploads/:filename', authenticate, serveUploadedFile);

  registerPublicRoutes(app);
  app.use('/api/admin', createAdminRouter());

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
