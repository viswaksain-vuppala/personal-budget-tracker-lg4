const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { Expense, Category } = require('../models');

function csvText(value) {
  // Quote every text value and neutralize cells a spreadsheet could interpret as formulas.
  const text = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

async function* rows(cursor, categories) {
  yield 'date,category,description,amount_inr\r\n';
  try {
    for await (const item of cursor) {
      const category = categories.get(String(item.category)) ?? 'Unknown category';
      const amount = Math.floor(item.amountPaise / 100) + '.' + String(item.amountPaise % 100).padStart(2, '0');
      yield [item.date, csvText(category), csvText(item.description), amount].join(',') + '\r\n';
    }
  } finally {
    await cursor.close();
  }
}

async function streamExpenses(user, filter, order, res) {
  const categories = new Map((await Category.find({ user }).select('name').lean())
    .map((item) => [String(item._id), item.name]));
  const cursor = Expense.find(filter).sort(order).lean().cursor();
  res.attachment('expenses.csv');
  res.set('Content-Type', 'text/csv; charset=utf-8');
  await pipeline(Readable.from(rows(cursor, categories)), res);
}

module.exports = streamExpenses;
