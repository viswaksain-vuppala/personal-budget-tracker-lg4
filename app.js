const express = require('express');
const { connectDatabase } = require('./config/db');
const { loadSettings } = require('./config/settings');
const createApp = require('./create-app');

const app = express();
let initialized;

async function initialize() {
  const settings = loadSettings();
  await connectDatabase(settings.mongoUri);
  // Vercel is the trusted proxy for requests reaching this function.
  if (process.env.VERCEL === '1') settings.trustProxy = 1;
  return createApp(settings, {
    logError: async (event) => console.error(JSON.stringify(event)),
  });
}

app.use(async (request, response, next) => {
  initialized ??= initialize().catch((error) => {
    initialized = undefined;
    throw error;
  });
  let tracker;
  try {
    tracker = await initialized;
  } catch (error) {
    console.error('Tracker initialization failed (' + error.name + ').');
    return response.status(503).set('Cache-Control', 'no-store').json({
      error: { code: 'SERVICE_UNAVAILABLE', message: 'The tracker is temporarily unavailable.' },
    });
  }
  tracker(request, response, next);
});

module.exports = app;
