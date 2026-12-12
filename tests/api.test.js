const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { setTimeout: delay } = require('node:timers/promises');
const path = require('node:path');
const { ObjectId } = require('mongoose').Types;
const bcrypt = require('bcryptjs');
const { User, Category, Budget } = require('../models');
const { issueToken } = require('../middleware/authenticate');
const { createLogger } = require('../utils/logger');
const { testServer, requestClient } = require('./harness');

test('LG4 REST API with MongoDB', async (t) => {
  const logs = await mkdtemp(path.join(tmpdir(), 'budget-logs-'));
  t.after(() => rm(logs, { recursive: true, force: true }));
  const server = await testServer({ logError: createLogger(logs) });
  t.after(server.close);
  const request = requestClient(server.url);
  const pass = randomBytes(16).toString('hex');
  const owner = { name: 'Sample Owner', email: 'owner@example.test', password: pass };
  const stranger = { name: 'Sample Visitor', email: 'visitor@example.test', password: pass };
  const otherMonth = '2026-02';
  const month = '2026-01';
  let token;
  let guestToken;
  let userId;
  let category;
  let otherCategory;
  let budget;
  let expense;

  async function data(method, route, options, expected = 200) {
    const response = await request(method, route, options);
    assert.equal(response.status, expected, JSON.stringify(response.body));
    return response.body.data;
  }

  await t.test('health reports an active MongoDB connection and security headers', async () => {
    const result = await request('GET', '/health');
    assert.equal(result.status, 200);
    assert.equal(result.body.data.database, 'connected');
    assert.match(result.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.ok(result.headers.get('x-request-id'));
  });

  await t.test('registers, normalizes the email, hashes the password, and strips the hash from the response', async () => {
    const account = await data('POST', '/auth/register', { body: { ...owner, email: owner.email.toUpperCase() } }, 201);
    userId = account._id;
    assert.equal(account.email, owner.email);
    assert.ok(!('passwordHash' in account));
    const row = await User.findById(userId).select('+passwordHash');
    assert.match(row.passwordHash, /^\$2[aby]\$/);
    assert.ok(await bcrypt.compare(pass, row.passwordHash));
    assert.ok(!('passwordHash' in JSON.parse(JSON.stringify(row))));
  });

  await t.test('rejects duplicate registration, invalid email, short and oversized UTF-8 passwords', async () => {
    assert.equal((await request('POST', '/auth/register', { body: owner })).status, 409);
    for (const change of [{ email: 'incomplete-email' }, { password: 'small' }, { password: '₹'.repeat(25) }]) {
      assert.equal((await request('POST', '/auth/register', { body: { ...owner, ...change } })).status, 400);
    }
  });

  await t.test('signs in two users and rejects incorrect credentials', async () => {
    await data('POST', '/auth/register', { body: stranger }, 201);
    for (const identity of [owner, stranger]) {
      const session = await data('POST', '/auth/login', { body: { email: identity.email, password: pass } });
      assert.equal(session.expiresIn, 3600);
      assert.ok(!('passwordHash' in session.user));
      if (identity === owner) token = session.token;
      else guestToken = session.token;
    }
    const denied = await request('POST', '/auth/login', { body: { email: owner.email, password: 'wrong-password' } });
    assert.equal(denied.status, 401);
    assert.equal(denied.body.error.code, 'INVALID_CREDENTIALS');
  });

  await t.test('rejects missing, invalid and expired tokens', async () => {
    const expired = issueToken(userId, { ...server.settings, jwtTtl: -5 });
    for (const [value, code] of [[undefined, 'AUTH_REQUIRED'], ['invalid', 'INVALID_TOKEN'], [expired, 'TOKEN_EXPIRED']]) {
      const result = await request('GET', '/users/profile', { token: value });
      assert.equal(result.status, 401);
      assert.equal(result.body.error.code, code);
    }
  });

  await t.test('reads and updates only the signed-in profile and rejects duplicate email changes', async () => {
    assert.equal((await data('GET', '/users/profile', { token }))._id, userId);
    assert.equal((await data('PATCH', '/users/profile', { token, body: { name: 'Updated Owner' } })).name, 'Updated Owner');
    assert.equal((await request('PATCH', '/users/profile', { token, body: { email: stranger.email } })).status, 409);
    assert.equal((await data('GET', '/users/profile', { token: guestToken })).name, stranger.name);
  });

  await t.test('creates, fetches, updates, searches and paginates categories', async () => {
    category = (await data('POST', '/categories', { token, body: { name: 'Groceries' } }, 201))._id;
    otherCategory = (await data('POST', '/categories', { token, body: { name: 'Transit' } }, 201))._id;
    assert.equal((await data('GET', '/categories/' + category, { token })).name, 'Groceries');
    assert.equal((await data('PATCH', '/categories/' + category, { token, body: { name: 'Groceries & Food' } })).name, 'Groceries & Food');
    assert.equal((await data('GET', '/categories?search=GROCERIES', { token })).length, 1);
    const result = await request('GET', '/categories?sort=-name&limit=1&page=1', { token });
    assert.equal(result.body.data[0]._id, otherCategory);
    assert.equal(result.body.meta.total, 2);
  });

  await t.test('rejects invalid IDs, malformed JSON, unexpected fields and invalid dates/amounts', async () => {
    for (const route of ['/categories/12', '/budgets/12', '/expenses/12']) {
      assert.equal((await request('GET', route, { token })).status, 400);
    }
    assert.equal((await request('GET', '/categories/' + new ObjectId(), { token })).status, 404);
    const malformed = await request('POST', '/categories', { token, raw: '{"name":' });
    assert.equal(malformed.body.error.code, 'INVALID_JSON');
    assert.equal((await request('POST', '/categories', { token, body: { name: 'Test', user: userId } })).status, 400);
    const base = { category, amountPaise: 100, description: 'Test', date: month + '-01' };
    for (const change of [{ amountPaise: -1 }, { amountPaise: 0 }, { amountPaise: 1.7 }, { date: '2026-02-29' }]) {
      assert.equal((await request('POST', '/expenses', { token, body: { ...base, ...change } })).status, 400);
    }
    assert.equal((await request('GET', '/expenses?from=2026-02-01&to=2026-01-01', { token })).status, 400);
    assert.equal((await request('GET', '/categories?page=0', { token })).status, 400);
  });

  await t.test('creates, fetches and filters budgets, rejects a duplicate, allows another month', async () => {
    const draft = { category, month, limitPaise: 10000 };
    const created = await data('POST', '/budgets', { token, body: draft }, 201);
    budget = created._id;
    assert.equal(created.spentPaise, 0);
    assert.equal((await data('GET', '/budgets/' + budget, { token })).limitPaise, 10000);
    assert.equal((await request('POST', '/budgets', { token, body: draft })).body.error.code, 'DUPLICATE_BUDGET');
    const second = await data('POST', '/budgets', { token, body: { ...draft, month: otherMonth } }, 201);
    assert.deepEqual((await data('GET', '/budgets?category=' + category + '&month=' + otherMonth, { token }))
      .map((item) => item._id), [second._id]);
    assert.equal((await request('DELETE', '/budgets/' + second._id, { token })).status, 204);
  });

  await t.test('MongoDB accepts exactly one concurrent budget creation', async () => {
    const body = { category: otherCategory, month, limitPaise: 45000 };
    const results = await Promise.all(Array.from({ length: 6 }, () => request('POST', '/budgets', { token, body })));
    assert.deepEqual(results.map((row) => row.status).sort(), [201, 409, 409, 409, 409, 409]);
    assert.equal(await Budget.countDocuments({ user: userId, category: otherCategory, month }), 1);
  });

  await t.test('recalculates under, equal, over and reset states after expense and budget changes', async () => {
    expense = (await data('POST', '/expenses', {
      token, body: { category, amountPaise: 8300, description: 'Weekly produce', date: month + '-05' },
    }, 201))._id;
    const budgetState = () => data('GET', '/budgets/' + budget, { token });
    let current = await budgetState();
    assert.equal(current.exceeded, false);
    assert.equal(current.remainingPaise, 1700);
    assert.equal(current.utilizationPercent, 83);

    await data('PATCH', '/expenses/' + expense, { token, body: { amountPaise: 10000 } });
    current = await budgetState();
    assert.equal(current.exceeded, false);
    assert.equal(current.remainingPaise, 0);
    assert.equal(current.utilizationPercent, 100);

    const extra = await data('POST', '/expenses', {
      token, body: { category, amountPaise: 1, description: 'Rounding check', date: month + '-31' },
    }, 201);
    current = await budgetState();
    assert.equal(current.exceeded, true);
    assert.equal(current.remainingPaise, -1);
    assert.equal(current.utilizationPercent, 100.01);

    assert.equal((await data('PATCH', '/budgets/' + budget, { token, body: { limitPaise: 10100 } })).exceeded, false);
    assert.equal((await data('PATCH', '/budgets/' + budget, { token, body: { limitPaise: 10000 } })).exceeded, true);
    assert.equal((await request('DELETE', '/expenses/' + extra._id, { token })).status, 204);
    assert.equal((await budgetState()).exceeded, false);
  });

  await t.test('rejects cross-account CRUD, foreign categories on writes and foreign list/export data', async () => {
    for (const [resource, id, body] of [
      ['categories', category, { name: 'Another name' }],
      ['budgets', budget, { limitPaise: 50 }],
      ['expenses', expense, { amountPaise: 25 }],
    ]) {
      for (const method of ['GET', 'PATCH', 'DELETE']) {
        assert.equal((await request(method, '/' + resource + '/' + id, {
          token: guestToken, body: method === 'PATCH' ? body : undefined,
        })).status, 404);
      }
      assert.deepEqual(await data('GET', '/' + resource, { token: guestToken }), []);
    }
    for (const [resource, body] of [
      ['budgets', { category, month, limitPaise: 1200 }],
      ['expenses', { category, date: month + '-01', amountPaise: 250, description: 'Sample' }],
    ]) {
      assert.equal((await request('POST', '/' + resource, { token: guestToken, body })).status, 404);
    }
    const dashboard = await data('GET', '/dashboard?month=' + month, { token: guestToken });
    assert.equal(dashboard.totalSpentPaise, 0);
    assert.equal((await request('GET', '/expenses/export', { token: guestToken })).body, 'date,category,description,amount_inr\r\n');
  });

  await t.test('filters expenses and calculates dashboard totals and category shares from matching dates', async () => {
    const transit = await data('POST', '/expenses', {
      token, body: { category: otherCategory, amountPaise: 15500, description: 'Bus pass', date: month + '-09' },
    }, 201);
    const feb = await data('POST', '/expenses', {
      token, body: { category, amountPaise: 20000, description: 'February produce', date: otherMonth + '-01' },
    }, 201);
    assert.equal((await data('GET', '/expenses/' + expense, { token })).categoryName, 'Groceries & Food');
    const sorted = await data('GET', '/expenses?month=' + month + '&sort=-amountPaise', { token });
    assert.deepEqual(sorted.map((item) => item._id), [transit._id, expense]);
    assert.deepEqual((await data('GET', '/expenses?search=PRODUCE&from=' + month + '-06&category=' + category,
      { token })).map((item) => item._id), [feb._id]);
    assert.deepEqual(await data('GET', '/expenses?month=' + month + '&from=' + otherMonth + '-01', { token }), []);
    const dashboard = await data('GET', '/dashboard?month=' + month, { token });
    assert.equal(dashboard.totalSpentPaise, 25500);
    assert.equal(dashboard.totalBudgetPaise, 55000);
    assert.equal(dashboard.remainingPaise, 29500);
    assert.equal(dashboard.categoryCount, 2);
    assert.equal(dashboard.categorySpending.length, 2);
    assert.equal(dashboard.exceededCount, 0);
    assert.deepEqual(dashboard.recentExpenses.map((item) => item._id), [transit._id, expense]);
    await data('PATCH', '/expenses/' + feb._id, { token, body: { date: month + '-31', category: otherCategory } });
    assert.equal((await data('GET', '/dashboard?month=' + otherMonth, { token })).totalSpentPaise, 0);
    assert.equal((await data('GET', '/dashboard?month=' + month, { token })).totalSpentPaise, 45500);
  });

  await t.test('streams filtered CSV with integer paise conversion and escaped quoted text', async () => {
    await data('PATCH', '/expenses/' + expense, { token, body: { description: '+Market, "organic"' } });
    const response = await request('GET', '/expenses/export?category=' + category + '&month=' + month, { token });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/csv/);
    assert.match(response.headers.get('content-disposition'), /expenses.csv/);
    assert.equal(response.body, 'date,category,description,amount_inr\r\n2026-01-05,"Groceries & Food","\'+Market, ""organic""",100.00\r\n');
  });

  await t.test('archives a category while preserving expense and budget history', async () => {
    assert.equal((await request('DELETE', '/categories/' + category, { token })).status, 204);
    assert.equal((await request('GET', '/categories/' + category, { token })).status, 404);
    assert.equal((await data('GET', '/expenses/' + expense, { token })).categoryArchived, true);
    assert.equal((await data('GET', '/budgets/' + budget, { token })).categoryArchived, true);
    assert.equal((await request('POST', '/expenses', {
      token, body: { category, date: month + '-01', amountPaise: 200, description: 'New' },
    })).status, 404);
    assert.equal((await request('DELETE', '/budgets/' + budget, { token })).status, 204);
    assert.equal((await data('GET', '/expenses/' + expense, { token }))._id, expense);
  });

  await t.test('returns a generic 500 and writes a redacted error log', async (subtest) => {
    subtest.mock.method(Category, 'countDocuments', () => { throw new Error('sensitive-test-marker'); });
    const response = await request('GET', '/dashboard?month=' + month, { token });
    assert.equal(response.status, 500);
    assert.equal(response.body.error.code, 'INTERNAL_ERROR');
    assert.ok(!JSON.stringify(response.body).includes('sensitive-test-marker'));
    const filename = path.join(logs, 'errors.jsonl');
    let content = '';
    for (let attempt = 0; attempt < 40 && !content; attempt++) {
      try { content = await readFile(filename, 'utf8'); } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      if (!content) await delay(25);
    }
    const logged = JSON.parse(content);
    assert.equal(logged.requestId, response.headers.get('x-request-id'));
    assert.equal(logged.route, '/dashboard');
    assert.ok(!content.includes('sensitive-test-marker') && !content.includes(token));
  });
});

test('authentication rate limiting returns 429', async (t) => {
  const server = await testServer({ settings: { authRateLimit: 1 } });
  t.after(server.close);
  const request = requestClient(server.url);
  assert.equal((await request('POST', '/auth/login', { body: {} })).status, 400);
  assert.equal((await request('POST', '/auth/login', { body: {} })).status, 429);
});
