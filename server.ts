import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { initDb } from './db.js';
import { PORT, warnIfUsingEphemeralSecret } from './server/config.js';
import { authenticate } from './server/auth.js';
import { apiLimiter } from './server/rateLimiter.js';
import { applyHttpsRedirect, applySecurityHeaders } from './server/security.js';
import { createAdminRouter } from './server/routes/adminRoutes.js';
import { registerPublicRoutes } from './server/routes/publicRoutes.js';
import { ensureUploadDir, serveUploadedFile } from './server/upload.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');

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

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
        return next();
      }

      const indexFile = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexFile)) {
        return res.status(500).send('Frontend build not found. Run `npm run build` first.');
      }

      return res.sendFile(indexFile);
    });
  } else {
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
