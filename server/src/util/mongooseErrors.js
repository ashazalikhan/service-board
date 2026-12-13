function handleMongooseError(err) {
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors)
      .map((e) => e.message)
      .join('; ');
    const next = new Error(message || 'Validation failed');
    next.status = 400;
    return next;
  }
  if (err.code === 11000) {
    const next = new Error('Duplicate value');
    next.status = 400;
    return next;
  }
  if (err.name === 'CastError') {
    const next = new Error('Not found');
    next.status = 404;
    return next;
  }
  return err;
}

module.exports = { handleMongooseError };