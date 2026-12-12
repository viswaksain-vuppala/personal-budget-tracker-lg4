const HttpError = require('../utils/http-error');

function handleErrors(logError) {
  return (error, req, res, next) => {
    if (res.headersSent || res.destroyed) return next(error);
    if (error instanceof HttpError) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    }
    if (error.code === 11000) {
      const isBudget = Boolean(error.keyPattern?.month);
      return res.status(409).json({
        error: {
          code: isBudget ? 'DUPLICATE_BUDGET' : 'DUPLICATE_EMAIL',
          message: isBudget ? 'This category already has a budget for that month.' : 'This email is already registered.',
        },
      });
    }
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'The request body contains invalid JSON.' } });
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large.' } });
    }
    if (['ValidationError', 'CastError'].includes(error.name)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Check the submitted data.' } });
    }

    // Route patterns and exception types avoid logging tokens, financial data and raw queries.
    void logError({
      time: new Date().toISOString(),
      requestId: req.id,
      method: req.method,
      route: req.route?.path ?? 'unmatched',
      type: error.name,
    }).catch(() => console.error('Could not write the log for request', req.id));
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' } });
  };
}

module.exports = { handleErrors };
