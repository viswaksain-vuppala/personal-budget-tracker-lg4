const { z } = require('zod');
const { maxPaise, monthPattern } = require('../models');
const { isCalendarDate } = require('../utils/dates');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Expected a MongoDB ObjectId');
const month = z.string().regex(monthPattern, 'Use YYYY-MM');
const date = z.string().refine(isCalendarDate, 'Use a valid YYYY-MM-DD date');
const email = z.string().trim().max(254).email().toLowerCase();
const password = z.string().min(8).refine(
  (value) => Buffer.byteLength(value, 'utf8') <= 72,
  'Password must fit within 72 UTF-8 bytes',
);
const name = z.string().trim().min(2).max(80);
const paise = z.number().int().min(1).max(maxPaise);
const description = z.string().trim().max(240);
const strict = (shape) => z.strictObject(shape);
const patch = (shape) => strict(shape).partial().refine(
  (value) => Object.keys(value).length > 0, 'Provide at least one field',
);

const category = { name: z.string().trim().min(1).max(60), description: description.optional() };
const budget = { category: objectId, month, limitPaise: paise };
const expense = { category: objectId, amountPaise: paise, description: description.min(1), date };
const search = z.string().trim().min(1).max(80).optional();
const positiveInt = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int());
const page = {
  page: positiveInt.pipe(z.number().min(1).max(10_000)).default(1),
  limit: positiveInt.pipe(z.number().min(1).max(100)).default(20),
};
const expenseFilters = {
  month: month.optional(), category: objectId.optional(), from: date.optional(), to: date.optional(),
  search, sort: z.enum(['date', '-date', 'amountPaise', '-amountPaise']).default('-date'),
};
const validRange = (value) => !value.from || !value.to || value.from <= value.to;

module.exports = {
  id: strict({ id: objectId }),
  register: strict({ name, email, password }),
  login: strict({
    email,
    password: z.string().min(1).refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
  }),
  profile: patch({ name, email }),
  category: strict(category),
  categoryPatch: patch(category),
  categories: strict({ ...page, search, sort: z.enum(['name', '-name', '-createdAt']).default('name') }),
  budget: strict(budget),
  budgetPatch: patch({ limitPaise: paise }),
  budgets: strict({ ...page, month: month.optional(), category: objectId.optional() }),
  expense: strict(expense),
  expensePatch: patch(expense),
  expenses: strict({ ...page, ...expenseFilters }).refine(validRange, 'Start date must be before end date'),
  exportExpenses: strict(expenseFilters).refine(validRange, 'Start date must be before end date'),
  dashboard: strict({ month: month.optional() }),
};
