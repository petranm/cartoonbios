import express from 'express';
import { createServer as createHttpServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCachedSupercartoons } from './src/server/supercartoonsParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const httpServer = createHttpServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.get('/api/supercartoons', async (_req, res) => {
    try {
      const payload = await getCachedSupercartoons();
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SuperCartoons onbereikbaar';
      res.status(502).json({ items: [], error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Het Klassieke Cartoon Theater draait op http://0.0.0.0:${PORT}`);
  });
}

startServer();
