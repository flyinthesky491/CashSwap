import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config';
import { spatialInfra } from './db/postgres';
import { store } from './db/store';
import { authRouter } from './routes/auth';
import { matchesRouter } from './routes/matches';
import { metaRouter } from './routes/meta';
import { swapsRouter } from './routes/swaps';
import { setupSocketHandlers } from './socket/handlers';

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || config.corsOrigins.includes(origin) || origin.startsWith('http://localhost:')) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  },
});

setupSocketHandlers(io);

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || config.corsOrigins.includes(origin) || origin.startsWith('http://localhost:')) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '256kb' }));
app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    limit: 180,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.get('/', (_req, res) => {
  res.json({
    name: 'CashSwap P2P API',
    tagline: 'Zero-fee, exact 1:1 hyperlocal Cash ↔ UPI peer matching',
    docs: '/api/meta/health',
  });
});

app.use('/api/meta', metaRouter);
app.use('/api/auth', authRouter);
app.use('/api/swaps', swapsRouter);
app.use('/api/matches', matchesRouter);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[api-error]', err);
  res.status(500).json({ error: 'Internal server error.' });
});

async function bootstrap() {
  const infra = await spatialInfra.init();
  server.listen(config.port, () => {
    console.log(
      `\n  CashSwap P2P API listening on http://localhost:${config.port}\n` +
        `  Spatial Engine : ${infra.mode}\n` +
        `  Daily Cap      : ₹${config.dailySwapLimitInr.toLocaleString('en-IN')}\n` +
        `  Dev OTP Mode   : ${config.devOtpMode ? 'ENABLED (preview code or 123456)' : 'DISABLED'}\n`
    );
  });
}

process.on('SIGINT', async () => {
  store.flushSync();
  await spatialInfra.close();
  process.exit(0);
});

void bootstrap();
