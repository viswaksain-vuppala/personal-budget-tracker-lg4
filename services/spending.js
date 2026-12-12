const { Budget, Category, Expense } = require('../models');

function monthRange(month) {
  return { $gte: month + '-01', $lte: month + '-31' };
}

function describeBudget(budget, spentPaise) {
  return {
    ...budget,
    spentPaise,
    remainingPaise: budget.limitPaise - spentPaise,
    utilizationPercent: Math.round((spentPaise / budget.limitPaise) * 10000) / 100,
    exceeded: spentPaise > budget.limitPaise,
  };
}

async function spendingByCategory(user, date, categories) {
  const match = { user, date };
  if (categories) match.category = { $in: categories };
  return Expense.aggregate([
    { $match: match },
    {
      $group: {
        _id: { category: '$category', month: { $substrBytes: ['$date', 0, 7] } },
        spentPaise: { $sum: '$amountPaise' },
      },
    },
  ]);
}

async function withBudgetSpending(user, budgets) {
  if (budgets.length === 0) return [];
  const months = budgets.map((budget) => budget.month).sort();
  const date = { $gte: monthRange(months[0]).$gte, $lte: monthRange(months.at(-1)).$lte };
  const categories = budgets.map((budget) => budget.category);
  const groups = await spendingByCategory(user, date, categories);
  const totals = new Map(groups.map(({ _id, spentPaise }) => [_id.category + ':' + _id.month, spentPaise]));
  return budgets.map((budget) => describeBudget(budget, totals.get(budget.category + ':' + budget.month) ?? 0));
}

async function categoryNames(user, ids) {
  const categories = await Category.find({ user, _id: { $in: ids } }).select('name archivedAt').lean();
  return new Map(categories.map(({ _id, name, archivedAt }) => [String(_id), { name, archivedAt }]));
}

async function withCategoryNames(user, records) {
  const names = await categoryNames(user, records.map((record) => record.category));
  return records.map((record) => {
    const category = names.get(String(record.category));
    return { ...record, categoryName: category?.name ?? 'Unknown category', categoryArchived: Boolean(category?.archivedAt) };
  });
}

async function getDashboard(user, month) {
  const date = monthRange(month);
  const [budgets, groups, recentExpenses, categoryCount] = await Promise.all([
    Budget.find({ user, month }).lean(),
    spendingByCategory(user, date),
    Expense.find({ user, date }).sort({ date: -1, createdAt: -1, _id: -1 }).limit(5).lean(),
    Category.countDocuments({ user, archivedAt: null }),
  ]);
  const limitByCategory = new Map(budgets.map((budget) => [String(budget.category), budget.limitPaise]));
  const spentByCategory = new Map(groups.map(({ _id, spentPaise }) => [String(_id.category), spentPaise]));
  const ids = [...new Set([...limitByCategory.keys(), ...spentByCategory.keys()])];
  const names = await categoryNames(user, ids);
  const categorySpending = ids.map((category) => ({
    category,
    categoryName: names.get(category)?.name ?? 'Unknown category',
    limitPaise: limitByCategory.get(category) ?? null,
    spentPaise: spentByCategory.get(category) ?? 0,
  })).sort((left, right) => right.spentPaise - left.spentPaise || left.categoryName.localeCompare(right.categoryName));
  const totalBudgetPaise = budgets.reduce((sum, item) => sum + item.limitPaise, 0);
  const totalSpentPaise = groups.reduce((sum, item) => sum + item.spentPaise, 0);
  const budgetDetails = budgets.map((item) => ({
    ...describeBudget(item, spentByCategory.get(String(item.category)) ?? 0),
    categoryName: names.get(String(item.category))?.name ?? 'Unknown category',
  })).sort((left, right) => Number(right.exceeded) - Number(left.exceeded) ||
      right.utilizationPercent - left.utilizationPercent);

  return {
    month, totalBudgetPaise, totalSpentPaise, remainingPaise: totalBudgetPaise - totalSpentPaise,
    categoryCount,
    exceededCount: budgetDetails.filter((item) => item.exceeded).length,
    budgetDetails,
    categorySpending,
    recentExpenses: await withCategoryNames(user, recentExpenses),
  };
}

module.exports = { monthRange, withBudgetSpending, withCategoryNames, categoryNames, getDashboard };
