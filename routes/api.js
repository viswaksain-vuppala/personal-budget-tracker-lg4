const express = require('express');
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const auth = require('../controllers/auth');
const categories = require('../controllers/categories');
const budgets = require('../controllers/budgets');
const expenses = require('../controllers/expenses');
const { authenticate } = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const schemas = require('../validators/requests');
const { getDashboard } = require('../services/spending');
const { currentMonth } = require('../utils/dates');

function body(schema) {
  return validate({ body: schema });
}

function query(schema) {
  return validate({ query: schema });
}

function crud(router, name, handlers, listSchema, createSchema, patchSchema) {
  const collection = '/' + name;
  const item = collection + '/:id';
  const id = validate({ params: schemas.id });
  router.get(collection, query(listSchema), handlers.list);
  router.post(collection, body(createSchema), handlers.create);
  router.get(item, id, handlers.get);
  router.patch(item, validate({ params: schemas.id, body: patchSchema }), handlers.update);
  router.delete(item, id, handlers.remove);
}

function createApi(settings) {
  const router = express.Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/health', (_req, res) => {
    const connected = mongoose.connection.readyState === 1;
    res.status(connected ? 200 : 503).json({ data: { status: connected ? 'ok' : 'unavailable', database: connected ? 'connected' : 'disconnected' } });
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: settings.authRateLimit ?? 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({
      error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Try again later.' },
    }),
  });
  router.post('/auth/register', authLimiter, body(schemas.register), auth.register);
  router.post('/auth/login', authLimiter, body(schemas.login), auth.login(settings));

  router.use(authenticate(settings));
  router.get('/users/profile', auth.getProfile);
  router.patch('/users/profile', body(schemas.profile), auth.updateProfile);
  router.get('/expenses/export', query(schemas.exportExpenses), expenses.exportCsv);
  crud(router, 'categories', categories, schemas.categories, schemas.category, schemas.categoryPatch);
  crud(router, 'budgets', budgets, schemas.budgets, schemas.budget, schemas.budgetPatch);
  crud(router, 'expenses', expenses, schemas.expenses, schemas.expense, schemas.expensePatch);
  router.get('/dashboard', query(schemas.dashboard), async (req, res) => {
    res.json({ data: await getDashboard(req.userId, req.input.query.month ?? currentMonth()) });
  });

  return router;
}

module.exports = createApi;
