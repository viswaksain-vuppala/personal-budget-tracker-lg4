const { DatabaseSync } = require('node:sqlite');

const db = new DatabaseSync(':memory:');
try {
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE categories (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE
    );
    CREATE TABLE expenses (
      id INTEGER PRIMARY KEY,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      description TEXT NOT NULL,
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0)
    );
  `);
  const category = db.prepare('INSERT INTO categories (name) VALUES (?)').run('Books');
  const expense = db.prepare('INSERT INTO expenses (category_id, description, amount_paise) VALUES (?, ?, ?)')
    .run(category.lastInsertRowid, 'Programming book', 65000);
  db.prepare('UPDATE expenses SET amount_paise = ? WHERE id = ?').run(62500, expense.lastInsertRowid);
  console.table(db.prepare(`
    SELECT c.name AS category, e.description, e.amount_paise
    FROM expenses AS e JOIN categories AS c ON c.id = e.category_id
    WHERE e.id = ?
  `).all(expense.lastInsertRowid));
  db.prepare('DELETE FROM expenses WHERE id = ?').run(expense.lastInsertRowid);
  console.log('Rows after delete:', db.prepare('SELECT COUNT(*) AS count FROM expenses').get().count);
} finally {
  db.close();
}
