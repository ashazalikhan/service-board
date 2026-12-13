const express = require('express');
const errorHandler = require('./middleware/errorHandler');

const routes = require('./routes');

const app = express();

app.use(express.json());

// API routes (health, services, incidents, board)
app.use('/api', routes);

// Everything else is undefined → 404 via error handler
app.use((req, res, next) => {
  const err = new Error('Not found');
  err.status = 404;
  next(err);
});

// Central error handler (last piece of middleware)
app.use(errorHandler);

module.exports = app;
