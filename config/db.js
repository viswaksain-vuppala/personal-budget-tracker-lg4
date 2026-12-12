const mongoose = require('mongoose');
const { User, Category, Budget, Expense } = require('../models');

async function connectDatabase(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    // Wait for the unique indexes before accepting requests.
    await Promise.all([User, Category, Budget, Expense].map((model) => model.createIndexes()));
  } catch (error) {
    await mongoose.disconnect();
    throw error;
  }
}

module.exports = { connectDatabase };
