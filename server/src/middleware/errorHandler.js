// Central error handler — used for every error produced by the API.
//
// Sets a sensible status code and responds with a JSON error body.
// Never leaks stack traces unless NODE_ENV is development.

const { handleMongooseError } = require('../util/mongooseErrors');

function errorHandler(err, _req, res, _next) {
  const normalized = handleMongooseError(err);
  const status = normalized.status || normalized.statusCode || 500;

  const body = {
    error: normalized.message || 'Internal Server Error',
  };

  if (process.env.NODE_ENV === 'development') {
    body.stack = normalized.stack;
  }

  res.status(status).json(body);
}

module.exports = errorHandler;
