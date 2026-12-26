export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFound(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: `No route for ${req.method} ${req.path}` } });
}

// Express recognises error handlers by their four arguments.
export function errorHandler(err, req, res, _next) {
  if (res.headersSent) return res.end();
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'invalid_json', message: 'The request body is not valid JSON' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'too_large', message: 'The request body is too large' } });
  }
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: { code: 'bad_request', message: 'The request could not be read' } });
  }
  console.error(`[api] ${req.method} ${req.path}`, err);
  return res.status(500).json({ error: { code: 'internal', message: 'Something went wrong on the server' } });
}
