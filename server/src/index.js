require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const errorHandler = require('./middleware/errorHandler');

const routes = require('./routes');

const app = express();

app.use(express.json());

// Health check (required by Phase 1 scope)
app.use('/api', routes);

// Everything else is undefined → 404 via error handler
app.use((req, res, next) => {
  const err = new Error('Not found');
  err.status = 404;
  next(err);
});

// Central error handler (last piece of middleware)
app.use(errorHandler);

const PORT = process.env.PORT || 3001;

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('mongoose connected');
    app.listen(PORT, () => {
      console.log(`server listening on :${PORT}`);
    });
  })
  .catch((err) => {
    console.error('mongoose connect error:', err.message);
    process.exit(1);
  });

module.exports = app;
