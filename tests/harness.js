const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { connectDatabase } = require('../config/db');
const createApp = require('../create-app');

async function testServer(options = {}) {
  const database = 'budget_test_' + randomBytes(8).toString('hex');
  let mongo;
  let server;
  async function close() {
    if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    try {
      if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
      if (mongo) await mongo.stop();
    }
  }

  try {
    const external = process.env.TEST_MONGODB_URI;
    if (!external) {
      mongo = await MongoMemoryServer.create({
        instance: { dbName: database, args: ['--nounixsocket', '--setParameter', 'diagnosticDataCollectionEnabled=false'] },
      });
    }
    const uri = external ? new URL(external) : null;
    if (uri) uri.pathname = '/' + database;
    await connectDatabase(uri?.href ?? mongo.getUri(database));
    const settings = { jwtSecret: randomBytes(48).toString('hex'), jwtTtl: 3600, ...options.settings };
    server = createApp(settings, options).listen(0, '127.0.0.1');
    await once(server, 'listening');
    return { url: 'http://127.0.0.1:' + server.address().port, settings, close };
  } catch (error) {
    await close();
    throw error;
  }
}

function requestClient(url) {
  return async function request(method, path, { token, body, raw } = {}) {
    const headers = {};
    if (token !== undefined) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined || raw !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(url + '/api' + path, {
      method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const type = response.headers.get('content-type') ?? '';
    const payload = type.includes('application/json') ? await response.json() : await response.text();
    return { status: response.status, body: payload, headers: response.headers };
  };
}

module.exports = { testServer, requestClient };
