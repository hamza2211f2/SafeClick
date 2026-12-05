const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const connectDB = require('./config/db');
const { getDbStatus } = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const sanitizeMiddleware = require('./middleware/sanitizeMiddleware');
const v1Routes = require('./routes/v1');
const { initSocket } = require('./utils/socket');
const { startWatchlistWorker } = require('./jobs/watchlistWorker');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  const localOrigins = ['http://localhost:5173', 'http://localhost:5000', 'http://127.0.0.1:5173'];
  if (localOrigins.includes(origin)) return true;
  if (allowedOrigins.includes(origin)) return true;
  try {
    const { hostname } = new URL(origin);
    if (hostname.endsWith('.vercel.app')) return true;
  } catch {
    return false;
  }
  return false;
};

app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(cors({
  origin: (origin, cb) => {
    if (isAllowedOrigin(origin)) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(sanitizeMiddleware);

// Ensure DB connection for serverless/API requests (cached across invocations)
app.use('/api', async (req, res, next) => {
  try {
    await connectDB();
    return next();
  } catch (err) {
    return next(err);
  }
});

const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false });
app.use('/api', apiLimiter);

const healthPayload = () => ({
  status: 'ok',
  service: 'SafeClick API',
  version: '2.0.0',
  environment: process.env.NODE_ENV || 'development',
  uptime: process.uptime(),
  timestamp: new Date().toISOString(),
  db: getDbStatus(),
});

app.get('/api/health', (req, res) => res.status(200).json(healthPayload()));
app.get('/api/v1/health', (req, res) => res.status(200).json(healthPayload()));

app.use('/api/v1', v1Routes);

// Serve built React client in production / single-service hosting
const clientDist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDist));
// Legacy frontend fallback
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.get(/^(?!\/api).*/, (req, res, next) => {
  const indexFile = path.join(clientDist, 'index.html');
  res.sendFile(indexFile, (err) => {
    if (err) next();
  });
});

app.use(notFound);
app.use(errorHandler);

const initRealtime = async () => {
  const { Server } = require('socket.io');
  const io = new Server(server, {
    cors: {
      origin: (origin, cb) => {
        if (isAllowedOrigin(origin)) return cb(null, true);
        return cb(new Error('Not allowed by CORS'));
      },
      credentials: true,
    },
  });
  io.on('connection', (socket) => {
    const { userId, role } = socket.handshake.auth || {};
    if (userId) socket.join(`user:${userId}`);
    if (role) socket.join(`role:${role}`);
    socket.emit('connected', { ok: true });
  });
  initSocket(io);
  return io;
};

const startServer = async () => {
  await connectDB();
  await initRealtime();
  startWatchlistWorker();
  return new Promise((resolve) => {
    server.listen(PORT, () => {
      console.log(`SafeClick server running on port ${PORT}`);
      resolve(server);
    });
  });
};

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = app;
module.exports.server = server;
module.exports.startServer = startServer;
module.exports.initRealtime = initRealtime;
