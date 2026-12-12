const express = require('express');

const router = express.Router();

// GET /api/health → { status: 'ok' }
router.get('/', (_req, res) => {
  res.json({ status: 'ok' });
});

// NOTE: GET /api/health responds with { status: 'ok' } whether or not Mongo is
// reachable — it is an API liveness probe, not a database health probe.
// Colour of an individual service (red/green) lives only in domain/health.js.

module.exports = router;
