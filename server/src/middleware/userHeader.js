// Phase 2: stand-in for auth — identity comes from X-User until real auth lands.
function userHeader(req, _res, next) {
  const header = req.get('X-User');
  req.createdBy = header && String(header).trim() ? String(header).trim() : 'unknown';
  next();
}

module.exports = userHeader;