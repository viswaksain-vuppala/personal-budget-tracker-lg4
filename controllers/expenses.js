const { Expense } = require('../models');
const { activeCategory, listRecords, ownRecord, requireRecord } = require('../services/records');
const { withCategoryNames } = require('../services/spending');
const expenseQuery = require('../services/expense-query');
const streamExpenses = require('../services/expense-export');

async function sendExpense(req, res, record, status = 200) {
  const item = requireRecord(record, 'Expense');
  const [data] = await withCategoryNames(req.userId, [item.toObject()]);
  res.status(status).json({ data });
}

async function list(req, res) {
  const { filter, order } = expenseQuery(req.userId, req.input.query);
  const { data, meta } = await listRecords(Expense, filter, order, req.input.query);
  res.json({ data: await withCategoryNames(req.userId, data), meta });
}

async function create(req, res) {
  const body = req.input.body;
  await activeCategory(req.userId, body.category);
  await sendExpense(req, res, await Expense.create({ ...body, user: req.userId }), 201);
}

async function get(req, res) {
  await sendExpense(req, res, await Expense.findOne(ownRecord(req)));
}

async function update(req, res) {
  const filter = ownRecord(req);
  const body = req.input.body;
  if (body.category) await activeCategory(req.userId, body.category);
  const item = await Expense.findOneAndUpdate(filter, body, { returnDocument: 'after', runValidators: true });
  await sendExpense(req, res, item);
}

async function remove(req, res) {
  requireRecord(await Expense.findOneAndDelete(ownRecord(req)), 'Expense');
  res.sendStatus(204);
}

async function exportCsv(req, res) {
  const { filter, order } = expenseQuery(req.userId, req.input.query);
  await streamExpenses(req.userId, filter, order, res);
}

module.exports = { list, create, get, update, remove, exportCsv };
