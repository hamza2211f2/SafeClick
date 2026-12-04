const mongoose = require('mongoose');

let memoryServer = null;
let cachedPromise = null;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    let mongoUri = process.env.MONGO_URI;

    if (process.env.NODE_ENV === 'test') {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      mongoUri = memoryServer.getUri();
    }

    if (!mongoUri) {
      throw new Error('MONGO_URI is not defined. Set it in your environment before starting the server.');
    }

    mongoose.set('strictQuery', true);
    await mongoose.connect(mongoUri);
    console.log('MongoDB connected');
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
