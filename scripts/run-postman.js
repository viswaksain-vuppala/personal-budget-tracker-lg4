const newman = require('newman');
const { ObjectId } = require('mongoose').Types;
const { issueToken } = require('../middleware/authenticate');
const { testServer } = require('../tests/harness');
const collection = require('../postman/Personal-Budget-Tracker.postman_collection.json');
const environment = require('../postman/Local.postman_environment.json');

async function run() {
  const server = await testServer();
  const expired = issueToken(new ObjectId(), { ...server.settings, jwtTtl: -5 });
  environment.values.find((entry) => entry.key === 'baseUrl').value = server.url;
  environment.values.find((entry) => entry.key === 'expiredToken').value = expired;
  try {
    const summary = await new Promise((resolve, reject) => {
      newman.run({ collection, environment, reporters: [], timeoutRequest: 10000 }, (error, result) => {
        if (error) reject(error);
        else resolve(result);
      });
    });
    for (const execution of summary.run.executions) {
      const failures = (execution.assertions ?? []).filter((item) => item.error).length;
      console.log((failures ? 'FAIL' : 'PASS') + ' ' + execution.item.name + ' · HTTP ' + (execution.response?.code ?? 'unavailable'));
    }
    const { requests, assertions } = summary.run.stats;
    console.log('Requests: ' + requests.total + ' | Assertions: ' + assertions.total + ' | Failures: ' + summary.run.failures.length);
    if (summary.run.failures.length) {
      // Avoid printing error objects that could include request credentials.
      for (const failure of summary.run.failures) console.error(failure.source?.name + ': ' + failure.error?.test);
      process.exitCode = 1;
    }
  } finally {
    await server.close();
  }
}

run().catch((error) => {
  console.error('Newman could not complete (' + error.name + ').');
  process.exitCode = 1;
});
