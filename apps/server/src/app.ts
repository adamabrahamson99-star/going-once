import express from 'express';
import { fileURLToPath } from 'node:url';

export function createApp(checkDatabase: () => Promise<void>) {
  const app = express();
  app.disable('x-powered-by');
  const web = fileURLToPath(new URL('../public/play/', import.meta.url));
  app.get(/^\/play$/, (_request, response) => response.redirect(308, '/play/'));
  app.use('/play', express.static(web, { index: 'index.html', dotfiles: 'deny' }));

  app.get('/healthz', (_request, response) => {
    response.set('Cache-Control', 'no-store').json({ status: 'ok' });
  });

  app.get('/readyz', async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    try {
      await checkDatabase();
      response.json({ status: 'ready' });
    } catch {
      response.status(503).json({ status: 'unavailable' });
    }
  });

  return app;
}
