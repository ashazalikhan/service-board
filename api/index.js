const mongoose = require('mongoose');
const app = require('../server/src/app');

module.exports = async (req, res) => {
  try {
    if (!global.__mongoConnection) {
      global.__mongoConnection = mongoose.connect(process.env.MONGODB_URI, {
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 5000,
      });
    }
    await global.__mongoConnection;
    return app(req, res);
  } catch {
    res.status(500).json({ error: 'Database connection failed' });
  }
};