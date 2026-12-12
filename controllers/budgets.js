const { Budget } = require('../models');
const { activeCategory, listRecords, ownRecord, requireRecord } = require('../services/records');
const { withBudgetSpending, withCategoryNames } = require('../services/spending');

async function enrich(user, budgets) {
  return withCategoryNames(user, await withBudgetSpending(user, budgets));
}

async function sendBudget(req, res, record, status = 200) {
  const budget = requireRecord(record, 'Budget');
  const [data] = await enrich(req.userId, [budget.toObject()]);
  res.status(status).json({ data });
}

async function list(req, res) {
  const { category, month } = req.input.query;
  const filter = { user: req.userId };
  if (month) filter.month = month;
  if (category) filter.category = category;
  const { data, meta } = await listRecords(Budget, filter, { month: -1, category: 1, _id: 1 }, req.input.query);
  res.json({ data: await enrich(req.userId, data), meta });
}

async function create(req, res) {
  const body = req.input.body;
  await activeCategory(req.userId, body.category);
  await sendBudget(req, res, await Budget.create({ ...body, user: req.userId }), 201);
}

async function get(req, res) {
  await sendBudget(req, res, await Budget.findOne(ownRecord(req)));
}

async function update(req, res) {
  const record = await Budget.findOneAndUpdate(ownRecord(req), req.input.body, {
    returnDocument: 'after', runValidators: true,
  });
  await sendBudget(req, res, record);
}

async function remove(req, res) {
  requireRecord(await Budget.findOneAndDelete(ownRecord(req)), 'Budget');
  res.sendStatus(204);
}

module.exports = { list, create, get, update, remove };
