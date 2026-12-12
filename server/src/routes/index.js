const router = require('express').Router();

// Phase 1: only /api/health exists. Other route files get mounted here in
// later phases (services, incidents, updates).
router.use('/health', require('./health'));

module.exports = router;
