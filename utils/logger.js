const { appendFile, mkdir } = require('node:fs/promises');
const path = require('node:path');

function createLogger(directory = path.resolve('logs')) {
  return async function logError(event) {
    await mkdir(directory, { recursive: true });
    await appendFile(path.join(directory, 'errors.jsonl'), JSON.stringify(event) + '\n', {
      encoding: 'utf8',
      mode: 0o600,
    });
  };
}

module.exports = { createLogger };
