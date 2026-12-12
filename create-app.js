const express = require('express');
const helmet = require('helmet');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const createApi = require('./routes/api');
const { handleErrors } = require('./middleware/errors');
const { createLogger } = require('./utils/logger');
const HttpError = require('./utils/http-error');

function createApp(settings, { logError = createLogger() } = {}) {
  const app = express();
  if (settings.trustProxy) app.set('trust proxy', settings.trustProxy);
  app.use(helmet({ contentSecurityPolicy: { directives: {
    upgradeInsecureRequests: null,
  } } }));
  app.use((req, res, next) => {
    req.id = randomUUID();
    res.set('X-Request-Id', req.id);
    next();
  });
  app.use('/api', express.json({ limit: '16kb' }), createApi(settings));
  app.use('/vendor/chart.js', express.static(path.join(__dirname, 'node_modules', 'chart.js', 'dist'), { index: false }));
  app.use(express.static(path.join(__dirname, 'public')));
  app.use((_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'This route was not found.')));
  app.use(handleErrors(logError));
  return app;
}

module.exports = createApp;
