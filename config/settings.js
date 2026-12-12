const dotenv = require('dotenv');

function loadSettings() {
  dotenv.config({ quiet: true });
  const { MONGODB_URI: mongoUri, JWT_SECRET: jwtSecret } = process.env;
  const port = Number(process.env.PORT ?? 3000);
  const jwtTtl = Number(process.env.JWT_TTL_SECONDS ?? 3600);

  if (!mongoUri) throw new Error('Set MONGODB_URI in .env.');
  if (!jwtSecret || Buffer.byteLength(jwtSecret) < 32 || jwtSecret.startsWith('replace-')) {
    throw new Error('Set JWT_SECRET to a random value of at least 32 bytes.');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT.');
  if (!Number.isInteger(jwtTtl) || jwtTtl < 1 || jwtTtl > 86400) {
    throw new Error('JWT_TTL_SECONDS must be between 1 and 86400.');
  }
  return { mongoUri, jwtSecret, port, jwtTtl };
}

module.exports = { loadSettings };
