const mongoose = require('mongoose');
const createApp = require('./create-app');
const { connectDatabase } = require('./config/db');
const { loadSettings } = require('./config/settings');

async function start() {
  const settings = loadSettings();
  await connectDatabase(settings.mongoUri);
  console.log('MongoDB connected and indexes are ready.');
  const server = createApp(settings).listen(settings.port, () => {
    console.log('Personal Budget Tracker is running at http://localhost:' + settings.port);
  });
  server.on('error', async (error) => {
    console.error('Server could not listen (' + error.code + ').');
    await mongoose.disconnect();
    process.exitCode = 1;
  });

  function shutdown() {
    server.close(async () => mongoose.disconnect());
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch((error) => {
  const knownSetting = /^(Set |Invalid |JWT_TTL_SECONDS )/.test(error.message);
  console.error(knownSetting ? error.message : 'Startup failed (' + error.name + '). Check your MongoDB settings.');
  process.exitCode = 1;
});
