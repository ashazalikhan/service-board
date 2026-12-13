const path = require('path');
const express = require('express');
const errorHandler = require('./middleware/errorHandler');

const routes = require('./routes');

const app = express();

const repoRoot = path.join(__dirname, '..', '..');
const clientDist = path.join(repoRoot, 'client', 'dist');

app.use(express.json());

// API routes (health, services, incidents, board)
app.use('/api', routes);

app.use(express.static(clientDist));

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const err = new Error('Not found');
    err.status = 404;
    next(err);
    return;
  }
  if (req.path.startsWith('/api')) {
    const err = new Error('Not found');
    err.status = 404;
    next(err);
    return;
  }

  res.sendFile(path.join(clientDist, 'index.html'), (sendErr) => {
    if (sendErr) {
      const err = new Error('Not found');
      err.status = 404;
      next(err);
    }
  });
});

// Central error handler (last piece of middleware)
app.use(errorHandler);

module.exports = app;
