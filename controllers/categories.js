const { Category } = require('../models');
const { listRecords, ownRecord, requireRecord, searchPattern } = require('../services/records');

function currentRecord(req) {
  return { ...ownRecord(req), archivedAt: null };
}

async function list(req, res) {
  const query = req.input.query;
  const filter = { user: req.userId, archivedAt: null };
  if (query.search) filter.name = searchPattern(query.search);
  const sort = { name: { name: 1 }, '-name': { name: -1 }, '-createdAt': { createdAt: -1 } };
  res.json(await listRecords(Category, filter, { ...sort[query.sort], _id: 1 }, query));
}

async function get(req, res) {
  res.json({ data: requireRecord(await Category.findOne(currentRecord(req)), 'Category') });
}

async function create(req, res) {
  const record = await Category.create({ user: req.userId, ...req.input.body });
  res.status(201).json({ data: record });
}

async function update(req, res) {
  const record = await Category.findOneAndUpdate(currentRecord(req), req.input.body, {
    returnDocument: 'after', runValidators: true,
  });
  res.json({ data: requireRecord(record, 'Category') });
}

async function remove(req, res) {
  const record = await Category.findOneAndUpdate(currentRecord(req), { archivedAt: new Date() });
  requireRecord(record, 'Category');
  res.sendStatus(204);
}

module.exports = { list, get, create, update, remove };
