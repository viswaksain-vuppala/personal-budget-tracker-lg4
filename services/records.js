const { Category } = require('../models');
const HttpError = require('../utils/http-error');

function requireRecord(record, label) {
  if (!record) throw new HttpError(404, 'NOT_FOUND', label + ' was not found.');
  return record;
}

async function activeCategory(user, id) {
  return requireRecord(await Category.findOne({ _id: id, user, archivedAt: null }), 'Category');
}

const ownRecord = (req) => ({ _id: req.input.params.id, user: req.userId });

function searchPattern(search) {
  return new RegExp(RegExp.escape(search), 'i');
}

async function listRecords(model, filter, sort, { page, limit }, projection) {
  const [data, total] = await Promise.all([
    model.find(filter).select(projection).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    model.countDocuments(filter),
  ]);
  return { data, meta: { page, limit, total } };
}

module.exports = { requireRecord, activeCategory, ownRecord, searchPattern, listRecords };
