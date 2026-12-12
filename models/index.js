const { Schema, model } = require('mongoose');
const { isCalendarDate } = require('../utils/dates');

const options = {
  timestamps: true,
  autoIndex: false,
  versionKey: false,
  toJSON: {
    transform(_document, result) {
      delete result.passwordHash;
      return result;
    },
  },
};

const reference = (ref) => ({ type: Schema.Types.ObjectId, ref, required: true });
const maxPaise = 100_000_000_000;
const monthPattern = /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/;
const paise = {
  type: Number, required: true, min: 1, max: maxPaise, validate: Number.isSafeInteger,
};

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
}, options);
userSchema.index({ email: 1 }, { unique: true });

const categorySchema = new Schema({
  user: reference('User'),
  name: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, default: '', maxlength: 240 },
  archivedAt: { type: Date, default: null },
}, options);
categorySchema.index({ user: 1, archivedAt: 1, name: 1 });

const budgetSchema = new Schema({
  user: reference('User'),
  category: reference('Category'),
  month: { type: String, required: true, match: monthPattern },
  limitPaise: paise,
}, options);
budgetSchema.index({ user: 1, category: 1, month: 1 }, { unique: true });
budgetSchema.index({ user: 1, month: 1 });

const expenseSchema = new Schema({
  user: reference('User'),
  category: reference('Category'),
  amountPaise: paise,
  description: { type: String, required: true, trim: true, maxlength: 240 },
  date: { type: String, required: true, validate: isCalendarDate },
}, options);
expenseSchema.index({ user: 1, date: -1 });
expenseSchema.index({ user: 1, category: 1, date: -1 });

module.exports = {
  User: model('User', userSchema),
  Category: model('Category', categorySchema),
  Budget: model('Budget', budgetSchema),
  Expense: model('Expense', expenseSchema),
  maxPaise,
  monthPattern,
};
