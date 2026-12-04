const mongoose = require('mongoose');

let memoryServer = null;
let cachedPromise = null;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    let mongoUri = process.env.MONGO_URI;
    const isProduction = process.env.NODE_ENV === 'production';
    const isTest = process.env.NODE_ENV === 'test';

    if (isTest) {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      mongoUri = memoryServer.getUri();
    }

    if (!mongoUri && isProduction) {
      throw new Error('MONGO_URI is not defined. Set it in your environment before starting the server.');
    }

    mongoose.set('strictQuery', true);

    if (isProduction) {
      await mongoose.connect(mongoUri);
      console.log('MongoDB connected');
      return mongoose.connection;
    }

    // Non-production: try configured MONGO_URI first with short timeout, then fall back to in-memory MongoDB.
    if (mongoUri) {
      try {
        await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 2000 });
        console.log('MongoDB connected');
        return mongoose.connection;
      } catch (err) {
        console.warn(`Local MongoDB unavailable (${err.message}). Falling back to in-memory MongoDB.`);
        try { await mongoose.disconnect(); } catch {}
      }
    } else {
      console.warn('MONGO_URI not set. Starting in-memory MongoDB for local development.');
    }

    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    console.log('MongoDB connected (in-memory fallback)');

    // Seed demo data if empty so demo accounts are ready immediately.
    try {
      const User = require('../models/User');
      const userCount = await User.countDocuments();
      if (userCount === 0) {
        const { seedDemoData } = require('../scripts/seed');
        await seedDemoData({ reset: true });
        console.log('In-memory demo data seeded');
      }
    } catch (seedErr) {
      console.warn(`In-memory seed skipped/failed: ${seedErr.message}`);
    }

    return mongoose.connection;
  })().catch((err) => {
    cachedPromise = null;
    throw err;
  });

  return cachedPromise;
};

const disconnectDB = async () => {
  cachedPromise = null;
  await mongoose.connection.close();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
};

const getDbStatus = () => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  return states[mongoose.connection.readyState] || 'unknown';
};

module.exports = connectDB;
module.exports.disconnectDB = disconnectDB;
module.exports.getDbStatus = getDbStatus;
