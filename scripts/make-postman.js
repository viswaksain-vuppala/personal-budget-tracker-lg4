const fs = require('node:fs');

const event = (listen, lines) => ({ listen, script: { type: 'text/javascript', exec: lines } });
const statusTest = (status) => 'pm.test("HTTP ' + status + '", () => pm.response.to.have.status(' + status + '));';
const check = (title, expression) => 'pm.test(' + JSON.stringify(title) + ', () => { ' + expression + '; });';
const store = (name, field = '_id') => 'pm.environment.set("' + name + '", pm.response.json().data.' + field + ');';
const code = (value) => check(value, 'pm.expect(pm.response.json().error.code).to.eql("' + value + '")');
const field = (name, value) => check(name + ' is correct', 'pm.expect(pm.response.json().data.' + name + ').to.eql(' + JSON.stringify(value) + ')');
const size = (length) => check('Expected record count', 'pm.expect(pm.response.json().data).to.have.lengthOf(' + length + ')');
const folder = (name, item) => ({ name, item });

function request(name, method, endpoint, status, { body, token = 'ownerToken', tests = [], pre = [] } = {}) {
  const result = { name, request: { method, url: '{{baseUrl}}/api' + endpoint, header: [] } };
  if (token) result.request.header.push({ key: 'Authorization', value: 'Bearer {{' + token + '}}' });
  if (body !== undefined) {
    result.request.header.push({ key: 'Content-Type', value: 'application/json' });
    result.request.body = { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } };
  }
  result.event = [event('test', [statusTest(status), ...tests])];
  if (pre.length) result.event.unshift(event('prerequest', pre));
  return result;
}

const register = { name: 'Sample Owner', email: '{{ownerEmail}}', password: '{{demoPassword}}' };
const credentials = { email: '{{ownerEmail}}', password: '{{demoPassword}}' };
const guest = { name: 'Sample Visitor', email: '{{guestEmail}}', password: '{{demoPassword}}' };
const januaryBudget = { category: '{{categoryId}}', month: '2026-01', limitPaise: 10000 };
const firstExpense = { category: '{{categoryId}}', date: '2026-01-10', amountPaise: 8000, description: 'Grocery run' };
const noToken = { token: null };

const collection = {
  info: {
    name: 'LG4 Personal Budget Tracker',
    description: 'Run the folders in order using the included local environment. Each run registers fresh demo accounts. Use an isolated MongoDB database for testing.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  item: [
    folder('Authentication', [
      request('Health and database connection', 'GET', '/health', 200, { ...noToken, tests: [field('database', 'connected')] }),
      request('Register owner', 'POST', '/auth/register', 201, {
        ...noToken, body: register,
        pre: [
          'const suffix = pm.variables.replaceIn("{{$guid}}");',
          'pm.environment.set("ownerEmail", "owner-" + suffix + "@example.test");',
          'pm.environment.set("guestEmail", "guest-" + suffix + "@example.test");',
          'pm.environment.set("demoPassword", pm.variables.replaceIn("{{$guid}}"));',
        ],
        tests: [check('Password hash omitted', 'pm.expect(pm.response.json().data).not.to.have.property("passwordHash")')],
      }),
      request('Duplicate owner email', 'POST', '/auth/register', 409, { ...noToken, body: register, tests: [code('DUPLICATE_EMAIL')] }),
      request('Sign in owner', 'POST', '/auth/login', 200, {
        ...noToken, body: credentials, tests: [store('ownerToken', 'token'), check('Token returned', 'pm.expect(pm.response.json().data.token).to.be.a("string")')],
      }),
      request('Incorrect password', 'POST', '/auth/login', 401, {
        ...noToken, body: { ...credentials, password: '{{guestEmail}}' }, tests: [code('INVALID_CREDENTIALS')],
      }),
      request('Register visitor', 'POST', '/auth/register', 201, { ...noToken, body: guest }),
      request('Sign in visitor', 'POST', '/auth/login', 200, {
        ...noToken, body: { email: guest.email, password: guest.password }, tests: [store('guestToken', 'token')],
      }),
    ]),
    folder('User management', [
      request('Get profile', 'GET', '/users/profile', 200, { tests: [field('name', 'Sample Owner')] }),
      request('Update profile', 'PATCH', '/users/profile', 200, { body: { name: 'Updated Owner' }, tests: [field('name', 'Updated Owner')] }),
    ]),
    folder('Categories', [
      request('Create Food', 'POST', '/categories', 201, { body: { name: 'Food' }, tests: [store('categoryId')] }),
      request('Create Temporary', 'POST', '/categories', 201, { body: { name: 'Temporary' }, tests: [store('temporaryCategoryId')] }),
      request('Find category', 'GET', '/categories/{{categoryId}}', 200, { tests: [field('name', 'Food')] }),
      request('Update category', 'PATCH', '/categories/{{categoryId}}', 200, {
        body: { name: 'Food and Groceries' }, tests: [field('name', 'Food and Groceries')],
      }),
      request('Search and sort categories', 'GET', '/categories?search=groceries&sort=-name&limit=1', 200, { tests: [size(1)] }),
      request('Archive category', 'DELETE', '/categories/{{temporaryCategoryId}}', 204),
      request('Archived category is hidden', 'GET', '/categories/{{temporaryCategoryId}}', 404, { tests: [code('NOT_FOUND')] }),
    ]),
    folder('Budgets', [
      request('Create the January budget', 'POST', '/budgets', 201, { body: januaryBudget, tests: [store('budgetId'), field('exceeded', false)] }),
      request('Get budget', 'GET', '/budgets/{{budgetId}}', 200, { tests: [field('limitPaise', 10000)] }),
      request('List January budget', 'GET', '/budgets?month=2026-01&category={{categoryId}}', 200, { tests: [size(1)] }),
      request('Update budget limit', 'PATCH', '/budgets/{{budgetId}}', 200, { body: { limitPaise: 10500 }, tests: [field('limitPaise', 10500)] }),
      request('Restore budget limit', 'PATCH', '/budgets/{{budgetId}}', 200, { body: { limitPaise: 10000 }, tests: [field('limitPaise', 10000)] }),
    ]),
    folder('Expenses', [
      request('Record first expense', 'POST', '/expenses', 201, { body: firstExpense, tests: [store('expenseId')] }),
      request('Get expense', 'GET', '/expenses/{{expenseId}}', 200, { tests: [field('amountPaise', 8000)] }),
      request('Filter and sort expenses', 'GET', '/expenses?month=2026-01&search=grocery&sort=-amountPaise&limit=1', 200, { tests: [size(1)] }),
      request('Export CSV', 'GET', '/expenses/export?month=2026-01', 200, {
        tests: [check('CSV header and amount', 'pm.expect(pm.response.text()).to.include("amount_inr").and.include("80.00")')],
      }),
    ]),
    folder('Dashboard', [
      request('January totals', 'GET', '/dashboard?month=2026-01', 200, {
        tests: [field('totalBudgetPaise', 10000), field('totalSpentPaise', 8000), field('remainingPaise', 2000), field('exceededCount', 0)],
      }),
    ]),
    folder('Access Rule', [
      request('Visitor cannot read category', 'GET', '/categories/{{categoryId}}', 404, { token: 'guestToken', tests: [code('NOT_FOUND')] }),
      request('Visitor cannot update budget', 'PATCH', '/budgets/{{budgetId}}', 404, {
        token: 'guestToken', body: { limitPaise: 5000 }, tests: [code('NOT_FOUND')],
      }),
      request('Visitor cannot delete expense', 'DELETE', '/expenses/{{expenseId}}', 404, { token: 'guestToken', tests: [code('NOT_FOUND')] }),
      request('Visitor cannot use owner category', 'POST', '/expenses', 404, { token: 'guestToken', body: firstExpense, tests: [code('NOT_FOUND')] }),
      request('Visitor has no budget records', 'GET', '/budgets?month=2026-01', 200, { token: 'guestToken', tests: [size(0)] }),
    ]),
    folder('Data Rule', [
      request('Duplicate January budget returns 409', 'POST', '/budgets', 409, { body: januaryBudget, tests: [code('DUPLICATE_BUDGET')] }),
      request('Same category in February is allowed', 'POST', '/budgets', 201, {
        body: { ...januaryBudget, month: '2026-02' }, tests: [store('februaryBudgetId')],
      }),
      request('Delete February budget', 'DELETE', '/budgets/{{februaryBudgetId}}', 204),
    ]),
    folder('Limit Rule', [
      request('Below limit', 'GET', '/budgets/{{budgetId}}', 200, { tests: [field('exceeded', false), field('remainingPaise', 2000)] }),
      request('Edit expense to exactly the limit', 'PATCH', '/expenses/{{expenseId}}', 200, { body: { amountPaise: 10000 } }),
      request('At limit remains clear', 'GET', '/budgets/{{budgetId}}', 200, { tests: [field('exceeded', false), field('remainingPaise', 0)] }),
      request('Add one paise above the limit', 'POST', '/expenses', 201, {
        body: { ...firstExpense, amountPaise: 1 }, tests: [store('extraExpenseId')],
      }),
      request('Exceeded alert is set', 'GET', '/budgets/{{budgetId}}', 200, {
        tests: [field('exceeded', true), field('remainingPaise', -1), field('utilizationPercent', 100.01)],
      }),
      request('Delete additional expense', 'DELETE', '/expenses/{{extraExpenseId}}', 204),
      request('Alert clears after deletion', 'GET', '/budgets/{{budgetId}}', 200, { tests: [field('exceeded', false)] }),
    ]),
    folder('Validation and error handling', [
      request('Missing token', 'GET', '/users/profile', 401, { ...noToken, tests: [code('AUTH_REQUIRED')] }),
      request('Invalid token', 'GET', '/users/profile', 401, { token: 'invalidToken', tests: [code('INVALID_TOKEN')] }),
      request('Expired token', 'GET', '/users/profile', 401, {
        token: 'expiredToken',
        tests: ['const expected = pm.environment.get("expiredToken") ? "TOKEN_EXPIRED" : "INVALID_TOKEN";',
          check('Expired fixture is rejected when supplied', 'pm.expect(pm.response.json().error.code).to.eql(expected)')],
      }),
      request('Reject invalid category ID', 'GET', '/categories/bad-id', 400, { tests: [code('VALIDATION_ERROR')] }),
      request('Reject invalid budget ID', 'GET', '/budgets/bad-id', 400, { tests: [code('VALIDATION_ERROR')] }),
      request('Reject invalid category body', 'POST', '/categories', 400, { body: { name: '' }, tests: [code('VALIDATION_ERROR')] }),
      request('Reject negative expense', 'POST', '/expenses', 400, { body: { ...firstExpense, amountPaise: -50 }, tests: [code('VALIDATION_ERROR')] }),
    ]),
  ],
};

const variables = {
  baseUrl: 'http://localhost:3000',
  invalidToken: 'invalid-format',
  expiredToken: '',
  ownerEmail: '',
  guestEmail: '',
  demoPassword: '',
  ownerToken: '',
  guestToken: '',
  categoryId: '',
  temporaryCategoryId: '',
  budgetId: '',
  februaryBudgetId: '',
  expenseId: '',
  extraExpenseId: '',
};
const environment = {
  name: 'Personal Budget Tracker (local)',
  values: Object.entries(variables).map(([key, value]) => ({
    key, value, enabled: true, type: /Token$|Password$/.test(key) ? 'secret' : 'default',
  })),
  _postman_variable_scope: 'environment',
};
fs.writeFileSync('postman/Personal-Budget-Tracker.postman_collection.json', JSON.stringify(collection, null, 2) + '\n');
fs.writeFileSync('postman/Local.postman_environment.json', JSON.stringify(environment, null, 2) + '\n');
