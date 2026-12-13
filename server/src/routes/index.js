const router = require('express').Router();
const userHeader = require('../middleware/userHeader');

router.use(userHeader);

router.use('/health', require('./health'));
router.use('/services', require('./services'));
router.use('/incidents', require('./incidents'));
router.use('/board', require('./board'));

module.exports = router;
