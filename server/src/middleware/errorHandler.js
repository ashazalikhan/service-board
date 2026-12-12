// Central error handler — used for every error produced by the API.
//
// Sets a sensible status code and responds with a JSON error body.
// Never leaks stack traces unless NODE_ENV is development.

function errorHandler(err, _req, res, _next) {
  const status = err.status || err.statusCode || 500;

  const body = {
    error: err.message || 'Internal Server Error',
  };

  if (process.env.NODE_ENV === 'development') {
    body.stack = err.stack;
  }

  res.status(status).json(body);
}

module.exports = errorHandler;
