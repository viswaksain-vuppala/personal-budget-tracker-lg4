const { monthRange } = require('./spending');
const { searchPattern } = require('./records');

function expenseQuery(user, { category, month, from, to, search, sort }) {
  const filter = { user };
  if (category) filter.category = category;
  if (search) filter.description = searchPattern(search);
  const monthDates = month ? monthRange(month) : {};
  const first = [from, monthDates.$gte].filter(Boolean).sort().at(-1);
  const last = [to, monthDates.$lte].filter(Boolean).sort()[0];
  if (first || last) {
    filter.date = {};
    if (first) filter.date.$gte = first;
    if (last) filter.date.$lte = last;
  }
  const sortOptions = {
    date: { date: 1 },
    '-date': { date: -1 },
    amountPaise: { amountPaise: 1 },
    '-amountPaise': { amountPaise: -1 },
  };
  return { filter, order: { ...sortOptions[sort], createdAt: -1, _id: -1 } };
}

module.exports = expenseQuery;
