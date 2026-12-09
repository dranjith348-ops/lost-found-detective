import path from 'path';
import fs from 'fs';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { api } from './routes/api';

const app = express();
app.set('trust proxy', 1); // Cloud Run sits behind a proxy
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '100kb' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true }));

app.get('/healthz', (_req, res) => res.json({ ok: true }));
app.get('/api/config', (_req, res) => res.json({ demoMode: config.demoMode }));
app.use('/api', api);

// Serve the built frontend (single container deploy)
const dist = path.resolve(__dirname, '../public');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

app.listen(config.port, () => console.log(`Lost & Found Detective API on :${config.port}`));
