const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { mkdir, readFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { User, Category, Budget, Expense } = require('../models');
const { testServer, requestClient } = require('../tests/harness');
const { currentMonth } = require('../utils/dates');

const screenshotDir = path.join('docs', 'screenshots');
const month = currentMonth();
const name = 'Demo Account';
const email = 'demo@example.test';
const password = randomBytes(16).toString('hex');
const exact = (text) => ({ name: text, exact: true });
const pauseForChart = (page, id) => page.waitForFunction(
  (canvasId) => window.Chart?.getChart(canvasId)?.animating !== true && Boolean(window.Chart?.getChart(canvasId)),
  id,
);
const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

async function capture(page, filename) {
  await page.screenshot({ path: path.join(screenshotDir, filename), fullPage: true, animations: 'disabled' });
}

async function submitEditor(page, title, inputs, options = {}) {
  await page.getByRole('button', exact(title)).click();
  const dialog = page.getByRole('dialog');
  for (const [label, value] of Object.entries(inputs)) await dialog.getByLabel(label, { exact: true }).fill(value);
  for (const [label, value] of Object.entries(options)) await dialog.getByLabel(label, { exact: true }).selectOption({ label: value });
  await dialog.getByRole('button', exact('Save')).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByRole('status').filter({ hasText: 'Changes saved.' }).waitFor();
}

async function evidencePage(page, filename, title, subtitle, entries) {
  await page.setContent(
    '<!doctype html><meta charset="utf-8"><title>' + title + '</title>' +
    '<style>body{font-family:system-ui;margin:0;background:#f4f7fc;color:#142347}' +
    'main{width:min(1030px,90%);margin:36px auto}h1{margin:0;font-size:32px}p{color:#52617b;margin:8px 0 22px}' +
    'section{background:#fff;border:1px solid #dfe6f1;border-radius:10px;margin-bottom:12px;padding:14px 18px}' +
    'h2{font-size:16px;margin:0 0 8px}pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;color:#244273;font-size:14px;line-height:1.4}</style>' +
    '<main><h1>' + title + '</h1><p>' + subtitle + '</p>' +
    entries.map(([label, data]) => '<section><h2>' + escape(label) + '</h2><pre>' +
      escape(typeof data === 'string' ? data : JSON.stringify(data, null, 2)) + '</pre></section>').join('') + '</main>',
  );
  await capture(page, filename);
}

async function apiEvidence(browser, server) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 760 } });
  const request = requestClient(server.url);
  const health = await request('GET', '/health');
  const registration = await request('POST', '/auth/register', {
    body: { name: 'API Demo', email: 'api@example.test', password },
  });
  const login = await request('POST', '/auth/login', { body: { email: 'api@example.test', password } });
  const token = login.body.data.token;
  const profile = await request('GET', '/users/profile', { token });
  const unauthorized = await request('GET', '/users/profile');
  assert.equal(registration.status, 201);
  assert.equal(profile.status, 200);
  assert.equal(unauthorized.status, 401);

  const info = await mongoose.connection.db.command({ buildInfo: 1 });
  await evidencePage(page, '07-authentication-and-health.png', 'Authentication and database health',
    'Live local API responses. The JWT value was redacted before rendering.', [
      ['GET /api/health · HTTP ' + health.status, { ...health.body.data, mongoVersion: info.version }],
      ['POST /api/auth/register · HTTP ' + registration.status, registration.body],
      ['POST /api/auth/login · HTTP ' + login.status, {
        data: { user: login.body.data.user, token: '[REDACTED]', expiresIn: login.body.data.expiresIn },
      }],
      ['GET /api/users/profile with Bearer token · HTTP ' + profile.status, profile.body],
      ['GET /api/users/profile without token · HTTP ' + unauthorized.status, unauthorized.body],
    ]);

  const created = await request('POST', '/categories', { token, body: { name: 'Food' } });
  const draft = { category: created.body.data._id, month, limitPaise: 10000 };
  const budget = await request('POST', '/budgets', { token, body: draft });
  const expense = await request('POST', '/expenses', {
    token, body: { category: draft.category, description: 'Food market', date: month + '-01', amountPaise: 10001 },
  });
  const lookup = '/budgets/' + budget.body.data._id;
  const exceeded = await request('GET', lookup, { token });
  const duplicate = await request('POST', '/budgets', { token, body: draft });
  const attempted = await request('GET', lookup, { token: (await request('POST', '/auth/login', { body: { email, password } })).body.data.token });
  const invalid = await request('PATCH', lookup, { token, body: { limitPaise: -1 } });
  const removed = await request('DELETE', '/expenses/' + expense.body.data._id, { token });
  const reset = await request('GET', lookup, { token });
  const balance = ({ spentPaise, limitPaise, remainingPaise, utilizationPercent, exceeded }) =>
    ({ spentPaise, limitPaise, remainingPaise, utilizationPercent, exceeded });
  assert.equal(exceeded.body.data.exceeded, true);
  assert.equal(reset.body.data.exceeded, false);
  assert.equal(duplicate.status, 409);
  assert.equal(attempted.status, 404);
  assert.equal(invalid.status, 400);
  assert.equal(removed.status, 204);
  await evidencePage(page, '08-rules-and-validation.png', 'Project rules in live API responses',
    'Requests were sent to the Express API backed by MongoDB. Budget responses show the spending fields.', [
      ['GET /api/budgets/:id as another user · HTTP ' + attempted.status, attempted.body],
      ['POST /api/budgets with duplicate category and month · HTTP ' + duplicate.status, duplicate.body],
      ['GET /api/budgets/:id after spending ₹100.01 against ₹100.00 · HTTP ' + exceeded.status, balance(exceeded.body.data)],
      ['DELETE /api/expenses/:id and fetch budget again · HTTP ' + removed.status + ' / ' + reset.status, balance(reset.body.data)],
      ['PATCH /api/budgets/:id with a negative limit · HTTP ' + invalid.status, invalid.body],
    ]);

  const account = await User.findOne({ email }).select('+passwordHash').lean();
  const collectionNames = (await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray())
    .map((item) => item.name).sort();
  const unique = (await Budget.collection.indexes()).find((index) => index.unique && index.key.month);
  assert.ok(unique);
  await evidencePage(page, '09-mongodb-collections.png', 'MongoDB collections and constraints',
    'Records queried from the live demo database. The bcrypt hash body was redacted before rendering.', [
      ['MongoDB listCollections', collectionNames],
      ['users document · selected fields', {
        _id: account._id, name: account.name, email: account.email,
        passwordHash: account.passwordHash.slice(0, 7) + '[REDACTED]',
        bcryptVerified: await bcrypt.compare(password, account.passwordHash),
      }],
      ['categories document', await Category.findOne({ name: 'Groceries' }).select('_id name user archivedAt').lean()],
      ['budgets document', await Budget.findOne({ limitPaise: 1500000 }).select('_id user category month limitPaise').lean()],
      ['expenses document', await Expense.findOne({ description: 'Weekly groceries' }).select('_id user category amountPaise description date').lean()],
      ['budgets unique compound index', { key: unique.key, unique: unique.unique }],
    ]);
  await page.close();
}

async function captureNewman(browser) {
  const output = await readFile('docs/test-results/newman.txt', 'utf8').catch(() => '');
  const results = output.split('\n').filter((line) => /^(PASS |FAIL |Requests:)/.test(line));
  if (!results.length) return;
  const page = await browser.newPage({ viewport: { width: 1120, height: 760 } });
  await evidencePage(page, '10-newman-results.png', 'Postman collection run',
    'Actual Newman command-line output. Newman runs Postman collections from the terminal.', [
      ['Summary and selected requests', [results.at(-1), '', ...results.filter((line) =>
        /register|Sign in|Visitor cannot|Duplicate January|At limit remains|Exceeded alert|Alert clears|Expired token|negative expense|CSV/i.test(line))].join('\n')],
    ]);
  await page.close();
}

async function captureLocalProject(browser) {
  const startup = await readFile('docs/test-results/startup.txt', 'utf8').catch(() => '');
  if (!startup.trim()) return;
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
    .trim().split('\n').filter((file) => file && !file.endsWith('.png') && !file.startsWith('docs/test-results/'));
  const page = await browser.newPage({ viewport: { width: 1120, height: 760 } });
  await evidencePage(page, '12-startup-and-project-files.png', 'Server startup and project files',
    'Actual server startup output and project paths reported by Git.', [
      ['Startup and health check', startup.trim()],
      ['Repository source and support files', files.join('\n')],
    ]);
  await page.close();
}

async function main() {
  const server = await testServer();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
    page.setDefaultTimeout(10000);
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await mkdir(screenshotDir, { recursive: true });
    await page.goto(server.url);
    await page.getByRole('heading', exact('Sign in')).waitFor();
    await capture(page, '01-sign-in.png');
    await page.getByRole('button', exact('Create an account')).click();
    await page.getByRole('heading', exact('Create an account')).waitFor();
    await capture(page, '02-registration.png');
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', exact('Create account')).click();
    await page.getByRole('heading', exact('Monthly overview')).waitFor();

    await page.getByRole('button', exact('Categories')).click();
    const categoryIds = new Map();
    for (const [category, description] of [
      ['Groceries', 'Food and household essentials'], ['Transport', 'Public transit and fuel'],
      ['Education', 'Books and course supplies'], ['Dining', 'Cafés and meals out'],
    ]) {
      await submitEditor(page, 'Add category', { Name: category, Description: description });
      const row = page.getByRole('row').filter({ hasText: category });
      await row.waitFor();
      categoryIds.set(category, await row.getByRole('button', exact('Edit')).getAttribute('data-id'));
    }
    await capture(page, '03-categories.png');

    await page.getByRole('button', exact('Budgets')).click();
    await page.getByRole('button', exact('Apply filters')).waitFor();
    await submitEditor(page, 'Add budget', { 'Monthly limit (₹)': '15000' }, { Category: 'Groceries' });
    await page.getByRole('row').filter({ hasText: 'Groceries' }).waitFor();
    await page.getByRole('button', exact('Expenses')).click();
    await page.getByRole('button', exact('Apply filters')).waitFor();
    await submitEditor(page, 'Add expense', { Description: 'Weekly groceries', 'Amount (₹)': '6150.75', Date: month + '-05' },
      { Category: 'Groceries' });
    const groceryRow = page.getByRole('row').filter({ hasText: 'Weekly groceries' });
    await groceryRow.getByRole('button', exact('Edit')).click();
    await page.getByRole('dialog').getByLabel('Amount (₹)', { exact: true }).fill('6150.80');
    await page.getByRole('dialog').getByRole('button', exact('Save')).click();
    await groceryRow.getByText('₹6,150.80', { exact: true }).waitFor();

    const request = requestClient(server.url);
    const { body } = await request('POST', '/auth/login', { body: { email, password } });
    const token = body.data.token;
    for (const [category, limitPaise] of [['Transport', 500000], ['Education', 900000], ['Dining', 450000]]) {
      assert.equal((await request('POST', '/budgets', { token, body: { category: categoryIds.get(category), month, limitPaise } })).status, 201);
    }
    for (const [category, description, amountPaise, day] of [
      ['Groceries', 'Household supplies', 325000, '13'],
      ['Transport', 'Metro card top-up', 237500, '09'],
      ['Education', 'Course materials', 476025, '08'],
      ['Dining', 'Dinner with friends', 275000, '07'],
      ['Dining', 'Weekend café visit', 281000, '10'],
    ]) {
      assert.equal((await request('POST', '/expenses', { token, body: { category: categoryIds.get(category), description, amountPaise, date: month + '-' + day } })).status, 201);
    }
    await page.getByRole('button', exact('Expenses')).click();
    await page.getByRole('row').filter({ hasText: 'Weekend café visit' }).waitFor();
    await capture(page, '04-expenses.png');
    await page.getByRole('searchbox', exact('Search')).fill('course');
    await page.getByRole('button', exact('Apply filters')).click();
    await page.getByRole('row').filter({ hasText: 'Course materials' }).waitFor();
    assert.equal(await page.locator('tbody tr').count(), 1);
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', exact('Export CSV')).click(),
    ]);
    const csv = await readFile(await download.path(), 'utf8');
    assert.match(csv, /Course materials/);
    assert.ok(!csv.includes('Weekly groceries'));

    await page.getByRole('button', exact('Budgets')).click();
    await page.getByRole('row').filter({ hasText: 'Dining' }).getByText('Over budget').waitFor();
    await capture(page, '05-budget-alert.png');
    await page.getByRole('button', exact('Overview')).click();
    await page.getByText('Budget alerts', { exact: true }).waitFor();
    await pauseForChart(page, 'comparison-chart');
    await pauseForChart(page, 'spending-chart');
    await capture(page, '06-dashboard.png');
    await page.setViewportSize({ width: 390, height: 844 });
    await pauseForChart(page, 'comparison-chart');
    await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth);
    await capture(page, '11-mobile-dashboard.png');

    await page.getByRole('button', exact('Profile')).click();
    await page.locator('#profile-form').getByLabel('Name', { exact: true }).fill('Demo Account Updated');
    await page.getByRole('button', exact('Save profile')).click();
    await page.getByText('Profile updated.', { exact: true }).waitFor();
    await page.reload();
    await page.getByText('Demo Account Updated', { exact: true }).waitFor();
    await page.getByRole('button', exact('Sign out')).click();
    await page.getByRole('heading', exact('Sign in')).waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem('budget-tracker-token')), null);
    assert.deepEqual(pageErrors, []);
    console.log('PASS Chromium registration, category create, budget create, expense create/edit, search, CSV, charts, mobile, profile, reload, and logout.');
    await apiEvidence(browser, server);
    await captureNewman(browser);
    await captureLocalProject(browser);
    console.log('PASS Live API and MongoDB evidence captured with redaction.');
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
