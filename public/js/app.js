'use strict';

const $ = (id) => document.getElementById(id);
const tokenKey = 'budget-tracker-token';
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const money = (paise) => currency.format(paise / 100);
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => entities[character]);
const today = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());
const monthLabel = (month) => new Intl.DateTimeFormat('en-IN', {
  month: 'long', year: 'numeric', timeZone: 'UTC',
}).format(new Date(month + '-01T00:00:00Z'));
const labels = {
  dashboard: ['Overview', 'Monthly overview', 'See where your money went and how much is left.'],
  categories: ['Categories', 'Categories', 'Organize your budgets and expenses.'],
  budgets: ['Budgets', 'Monthly budgets', 'Set a spending limit for each category.'],
  expenses: ['Expenses', 'Expenses', 'Record, filter, and export your spending.'],
  profile: ['Profile', 'Your profile', 'Manage your name and email address.'],
};
const state = { view: 'dashboard', user: null, month: today().slice(0, 7), register: false };
let filters = {};
let records = [];
let choices = [];
let charts = [];
let activeRender = 0;
let editorAction;

async function api(path, { method = 'GET', body, csv = false } = {}) {
  const headers = {};
  const token = sessionStorage.getItem(tokenKey);
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api' + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (csv && response.ok) return response.blob();
  if (response.status === 204) return;
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && token && !path.startsWith('/auth/')) {
      signOut('Your session ended. Sign in again.');
    }
    const details = result.error?.details?.map((detail) => detail.message).join(' ');
    throw new Error(details || result.error?.message || 'The request failed.');
  }
  return result;
}

function switchAuth(register, message = '') {
  state.register = register;
  $('auth-title').textContent = register ? 'Create an account' : 'Sign in';
  $('auth-submit').textContent = register ? 'Create account' : 'Sign in';
  $('auth-switch').textContent = register ? 'Already have an account? Sign in' : 'Create an account';
  $('name-field').hidden = !register;
  const name = $('auth-form').elements.namedItem('name');
  const password = $('auth-form').elements.namedItem('password');
  name.required = register;
  password.minLength = register ? 8 : 1;
  password.autocomplete = register ? 'new-password' : 'current-password';
  $('auth-feedback').textContent = message;
}

function signOut(message = '') {
  activeRender++;
  sessionStorage.removeItem(tokenKey);
  state.user = null;
  $('auth-form').reset();
  $('workspace').hidden = true;
  $('auth').hidden = false;
  if ($('editor').open) $('editor').close();
  switchAuth(false, message);
}

function setUser(user) {
  state.user = user;
  $('profile-name').textContent = user.name;
  $('initials').textContent = user.name.split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0]).join('').toUpperCase();
}

function showWorkspace(user) {
  setUser(user);
  $('auth').hidden = true;
  $('workspace').hidden = false;
  navigate('dashboard');
}

$('auth-switch').addEventListener('click', () => switchAuth(!state.register));
$('logout').addEventListener('click', () => signOut());
$('auth-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  const credentials = { email: values.email, password: values.password };
  const button = $('auth-submit');
  button.disabled = true;
  $('auth-feedback').textContent = '';
  try {
    if (state.register) await api('/auth/register', { method: 'POST', body: { name: values.name, ...credentials } });
    const { data } = await api('/auth/login', { method: 'POST', body: credentials });
    sessionStorage.setItem(tokenKey, data.token);
    $('auth-form').reset();
    showWorkspace(data.user);
  } catch (error) {
    $('auth-feedback').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

function notify(message, isError = false) {
  $('notice').textContent = message;
  $('notice').hidden = !message;
  $('notice').classList.toggle('error', isError);
}

function monthInput(value, name = 'month') {
  return '<label>Month<input name="' + name + '" type="month" value="' + escape(value) +
    '" min="0001-01" max="9999-12" required></label>';
}

function params(values) {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value) searchParams.set(key, value);
  }
  return '?' + searchParams.toString();
}

function navigate(view) {
  state.view = view;
  filters = { page: 1 };
  notify('');
  renderView();
}

function renderActions(view) {
  const monthFilter = ['dashboard', 'budgets', 'expenses'].includes(view)
    ? '<form id="month-form">' + monthInput(state.month) + '</form>' : '';
  const addLabel = { categories: 'Add category', budgets: 'Add budget', expenses: 'Add expense' }[view];
  $('view-actions').innerHTML = monthFilter +
    (view === 'expenses' ? '<button type="button" class="secondary" data-action="export">Export CSV</button>' : '') +
    (addLabel ? '<button type="button" class="primary" data-action="add"' + (view === 'categories' ? '' : ' disabled') + '>' + addLabel + '</button>' : '');
}

async function allCategories() {
  const entries = [];
  let page = 1;
  do {
    const response = await api('/categories' + params({ page, limit: 100 }));
    entries.push(...response.data);
    if (page * response.meta.limit >= response.meta.total) break;
    page++;
  } while (page <= 10_000);
  return entries;
}

async function renderView() {
  const version = ++activeRender;
  const view = state.view;
  for (const chart of charts) chart.destroy();
  charts = [];
  records = [];
  choices = [];
  for (const button of document.querySelectorAll('[data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  [$('section-name').textContent, $('heading').textContent, $('subtitle').textContent] = labels[view];
  renderActions(view);
  $('content').innerHTML = '<div class="panel"><p class="empty" role="status">Loading…</p></div>';
  $('content').setAttribute('aria-busy', 'true');
  try {
    if (view === 'dashboard') {
      const { data } = await api('/dashboard' + params({ month: state.month }));
      if (version === activeRender) renderDashboard(data);
    } else if (view === 'profile') {
      const { data } = await api('/users/profile');
      if (version === activeRender) renderProfile(data);
    } else {
      const [result, categories] = await Promise.all([
        api('/' + view + params({ ...filters, limit: 10, month: view === 'categories' ? '' : state.month })),
        view === 'categories' ? [] : allCategories(),
      ]);
      if (version === activeRender) {
        const lastPage = Math.max(1, Math.ceil(result.meta.total / result.meta.limit));
        if (result.meta.page > lastPage) {
          filters.page = lastPage;
          return renderView();
        }
        records = result.data;
        choices = categories;
        const addButton = $('view-actions').querySelector('[data-action=add]');
        if (addButton) addButton.disabled = false;
        renderRecords(view, result);
      }
    }
  } catch (error) {
    if (version === activeRender) {
      $('content').innerHTML = '<div class="panel"><p class="empty">' + escape(error.message) +
        '</p><button class="secondary" type="button" data-action="retry">Retry</button></div>';
    }
  } finally {
    if (version === activeRender) $('content').removeAttribute('aria-busy');
  }
}

function stat(label, value, note = '', tone = '') {
  return '<article class="stat"><span class="stat-label">' + label + '</span><strong class="' + tone + '">' +
    escape(value) + '</strong>' + (note ? '<small>' + note + '</small>' : '') + '</article>';
}

function statusPill(budget) {
  if (budget.exceeded) return '<span class="pill over">Over budget</span>';
  return '<span class="pill">' + (budget.spentPaise === budget.limitPaise ? 'At limit' : 'Within budget') + '</span>';
}

function progress(budget) {
  return '<div><div class="budget-line"><strong>' + escape(budget.categoryName) + '</strong>' +
    statusPill(budget) + '</div><progress aria-label="' + escape(budget.categoryName + ' budget used') +
    '" class="' + (budget.exceeded ? 'over' : '') + '" value="' + Math.min(100, budget.utilizationPercent) +
    '" max="100"></progress><div class="budget-line"><small>' + money(budget.spentPaise) + ' of ' +
    money(budget.limitPaise) + '</small><small>' + budget.utilizationPercent + '% used</small></div></div>';
}

function empty(message) {
  return '<p class="empty">' + message + '</p>';
}

function chartMarkup(available, id, label, message) {
  return available ? '<div class="chart"><canvas id="' + id + '" role="img" aria-label="' + label +
    '"></canvas></div>' : empty(message);
}

function renderDashboard(data) {
  const spending = data.categorySpending.filter((item) => item.spentPaise > 0);
  const chartAvailable = Boolean(window.Chart);
  $('content').innerHTML = '<div class="stats">' +
    stat('Monthly budget', money(data.totalBudgetPaise), monthLabel(data.month)) +
    stat('Spent this month', money(data.totalSpentPaise), data.categoryCount + ' active categories') +
    stat('Remaining', money(data.remainingPaise), '', data.remainingPaise < 0 ? 'alert-text' : 'healthy') +
    stat('Budget alerts', data.exceededCount, data.exceededCount ? 'Categories over their limit' : 'No limits exceeded',
      data.exceededCount ? 'alert-text' : 'healthy') + '</div>' +
    '<div class="dashboard-grid"><section class="panel"><h2>Budget vs. actual</h2>' +
    chartMarkup(chartAvailable && data.categorySpending.length, 'comparison-chart', 'Budget and actual spending by category', 'Add a budget or expense to see the comparison.') +
    '</section><section class="panel"><h2>Spending by category</h2>' +
    chartMarkup(chartAvailable && spending.length, 'spending-chart', 'Category shares of spending', 'Add an expense to see your spending breakdown.') +
    '</section><section class="panel"><h2>Budget progress</h2>' +
    (data.budgetDetails.length ? '<div class="budget-list">' + data.budgetDetails.map(progress).join('') + '</div>' :
      empty('Set a monthly budget to track progress.')) +
    '</section><section class="panel"><h2>Recent expenses</h2>' +
    (data.recentExpenses.length ? expenseTable(data.recentExpenses, false) : empty('No expenses recorded for this month.')) +
    '</section></div>';
  if ($('comparison-chart')) {
    const categories = data.categorySpending;
    charts.push(new Chart($('comparison-chart'), {
      type: 'bar',
      data: { labels: categories.map((item) => item.categoryName), datasets: [
        { label: 'Budget', data: categories.map((item) => item.limitPaise === null ? null : item.limitPaise), backgroundColor: '#adc3f8', borderRadius: 5 },
        { label: 'Actual', data: categories.map((item) => item.spentPaise), backgroundColor: '#3064df', borderRadius: 5 },
      ] },
      options: {
        animation: false, resizeDelay: 120, maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, ticks: { callback: money } }, x: { ticks: { autoSkip: true, maxTicksLimit: 8 } } },
        plugins: { tooltip: { callbacks: { label: (context) => context.dataset.label + ' ' + money(context.raw) } } },
      },
    }));
  }
  if ($('spending-chart')) {
    const palette = ['#3164dd', '#2aa49a', '#e6a73a', '#8466d6', '#e37891', '#6191be', '#45755a'];
    charts.push(new Chart($('spending-chart'), {
      type: 'doughnut',
      data: {
        labels: spending.map((item) => item.categoryName),
        datasets: [{ data: spending.map((item) => item.spentPaise), backgroundColor: spending.map((_item, index) => palette[index % palette.length]), borderWidth: 2 }],
      },
      options: {
        animation: false, maintainAspectRatio: false, cutout: '66%',
        plugins: {
          legend: { position: 'right', labels: { boxWidth: 9, usePointStyle: true, padding: 12 } },
          tooltip: { callbacks: { label: (context) => context.label + ' ' + money(context.raw) } },
        },
      },
    }));
  }
}

function rowButtons(item, removeLabel = 'Delete') {
  return '<td class="row-actions"><button type="button" class="quiet" data-action="edit" data-id="' +
    escape(item._id) + '">Edit</button><button type="button" class="quiet delete" data-action="delete" data-id="' +
    escape(item._id) + '">' + removeLabel + '</button></td>';
}

function categoryLabel(item) {
  return escape(item.categoryName) + (item.categoryArchived ? ' (archived)' : '');
}

function expenseTable(items, editable) {
  return '<div class="table-wrap"><table><thead><tr><th>Description</th><th>Category</th><th>Date</th>' +
    '<th class="amount">Amount</th>' + (editable ? '<th><span>Actions</span></th>' : '') +
    '</tr></thead><tbody>' + items.map((item) => '<tr><td>' + escape(item.description) + '</td><td>' +
    categoryLabel(item) + '</td><td>' + escape(item.date) + '</td><td class="amount">' +
    money(item.amountPaise) + '</td>' + (editable ? rowButtons(item) : '') + '</tr>').join('') +
    '</tbody></table></div>';
}

function categoryTable(items) {
  return '<div class="table-wrap"><table><thead><tr><th>Category</th><th>Description</th><th>Actions</th></tr></thead><tbody>' +
    items.map((item) => '<tr><td><strong>' + escape(item.name) + '</strong></td><td>' +
      escape(item.description || '—') + '</td>' + rowButtons(item, 'Archive') + '</tr>').join('') +
    '</tbody></table></div>';
}

function budgetTable(items) {
  return '<div class="table-wrap"><table><thead><tr><th>Category</th><th class="amount">Limit</th><th class="amount">Spent</th>' +
    '<th class="amount">Remaining</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
    items.map((item) => '<tr><td><strong>' + categoryLabel(item) + '</strong></td><td class="amount">' +
      money(item.limitPaise) + '</td><td class="amount">' + money(item.spentPaise) + '</td><td class="amount">' +
      money(item.remainingPaise) + '</td><td>' + statusPill(item) + ' <small>' + item.utilizationPercent +
      '%</small></td>' + rowButtons(item) + '</tr>').join('') + '</tbody></table></div>';
}

function options(items, selected) {
  return items.map(([value, label]) => '<option value="' + escape(value) + '"' +
    (value === selected ? ' selected' : '') + '>' + escape(label) + '</option>').join('');
}

function select(label, name, values, selected, required = false) {
  return '<label>' + label + '<select name="' + name + '" aria-label="' + label + '"' +
    (required ? ' required' : '') + '>' +
    options(values, selected) + '</select></label>';
}

function categoryChoices() {
  return choices.map((item) => [item._id, item.name]);
}

function filtersFor(view) {
  const searchInput = '<label>Search<input name="search" type="search" maxlength="80" value="' +
    escape(filters.search) + '" placeholder="' + (view === 'categories' ? 'Category name' : 'Description') + '"></label>';
  const categoryFilter = select('Category', 'category', [['', 'All categories'], ...categoryChoices()], filters.category);
  if (view === 'categories') {
    return searchInput + select('Sort', 'sort', [['name', 'Name A–Z'], ['-name', 'Name Z–A'], ['-createdAt', 'Newest']],
      filters.sort ?? 'name');
  }
  if (view === 'budgets') return categoryFilter;
  return searchInput + categoryFilter +
    select('Sort', 'sort', [['-date', 'Newest'], ['date', 'Oldest'], ['-amountPaise', 'Highest amount'], ['amountPaise', 'Lowest amount']],
      filters.sort ?? '-date') +
    '<label>From<input type="date" name="from" value="' + escape(filters.from) + '"></label>' +
    '<label>To<input type="date" name="to" value="' + escape(filters.to) + '"></label>';
}

function renderRecords(view, { data, meta }) {
  const table = { categories: categoryTable, expenses: (items) => expenseTable(items, true), budgets: budgetTable }[view];
  const last = Math.max(1, Math.ceil(meta.total / meta.limit));
  const pagination = last === 1 ? '' : '<div class="pagination"><button type="button" class="secondary" data-action="previous"' +
    (meta.page <= 1 ? ' disabled' : '') + '>Previous</button><span>Page ' + meta.page + ' of ' + last +
    '</span><button type="button" class="secondary" data-action="next"' + (meta.page >= last ? ' disabled' : '') +
    '>Next</button></div>';
  $('content').innerHTML = '<form id="filters" class="filters">' + filtersFor(view) +
    '<button class="secondary">Apply filters</button></form><section class="panel">' +
    (data.length ? table(data) : empty('No ' + view + ' match this view.')) + pagination + '</section>';
}

function renderProfile(user) {
  setUser(user);
  $('content').innerHTML = '<section class="panel"><form class="profile-form" id="profile-form">' +
    '<label>Name<input name="name" autocomplete="name" required minlength="2" maxlength="80" value="' + escape(user.name) +
    '"></label><label>Email<input name="email" type="email" autocomplete="email" required maxlength="254" value="' +
    escape(user.email) + '"></label><button class="primary">Save profile</button></form></section>';
}

function amountField(label, name, value) {
  return '<label>' + label + ' (₹)<input name="' + name +
    '" type="number" inputmode="decimal" min="0.01" max="1000000000" step="0.01" value="' +
    (value ? (value / 100).toFixed(2) : '') + '" required></label>';
}

function toPaise(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error('Enter an amount with up to two decimal places.');
  const [rupees, paise = ''] = value.split('.');
  return Number(rupees) * 100 + Number(paise.padEnd(2, '0'));
}

function editorFields(view, item) {
  if (view === 'categories') {
    return '<label>Name<input name="name" maxlength="60" required value="' + escape(item?.name) +
      '" placeholder="Food, Transport, or Education"></label><label>Description<textarea name="description" ' +
      'maxlength="240" rows="3">' + escape(item?.description) + '</textarea></label>';
  }

  const available = categoryChoices();
  if (item?.categoryArchived) available.push([item.category, item.categoryName + ' (archived)']);
  const category = select('Category', 'category', [['', 'Choose a category'], ...available], item?.category, true);
  if (view === 'budgets') {
    return (item ? '<p class="empty">' + escape(item.categoryName) + ' · ' + monthLabel(item.month) + '</p>' :
      category + monthInput(state.month)) + amountField('Monthly limit', 'limitPaise', item?.limitPaise);
  }
  const date = item?.date ?? (today().startsWith(state.month) ? today() : state.month + '-01');
  return category + '<label>Description<input name="description" required maxlength="240" value="' +
    escape(item?.description) + '"></label>' + amountField('Amount', 'amountPaise', item?.amountPaise) +
    '<label>Date<input name="date" type="date" value="' + escape(date) + '" required></label>';
}

function openEditor(item, removing = false) {
  const view = state.view;
  if (!item && view !== 'categories' && choices.length === 0) {
    return notify('Add a category before creating a ' + (view === 'budgets' ? 'budget.' : 'expense.'), true);
  }
  const label = { categories: 'category', budgets: 'budget', expenses: 'expense' }[view];
  const verb = removing ? (view === 'categories' ? 'Archive' : 'Delete') : item ? 'Edit' : 'Add';
  $('editor-title').textContent = verb + ' ' + label;
  $('editor-fields').innerHTML = removing ? '<p>' + (view === 'categories'
    ? 'Archive this category? Existing budgets and expenses will keep their category.'
    : 'Delete this ' + label + '? This action is permanent.') + '</p>' : editorFields(view, item);
  $('editor-feedback').textContent = '';
  const submit = $('editor-submit');
  submit.textContent = removing ? verb : 'Save';
  submit.className = removing ? 'danger' : 'primary';
  submit.disabled = false;
  editorAction = async (values) => {
    if (values.limitPaise !== undefined) values.limitPaise = toPaise(values.limitPaise);
    if (values.amountPaise !== undefined) values.amountPaise = toPaise(values.amountPaise);
    if (item && values.category === item.category) delete values.category;
    await api('/' + view + (item ? '/' + item._id : ''), removing ? { method: 'DELETE' } :
      { method: item ? 'PATCH' : 'POST', body: values });
    $('editor').close();
    notify(removing ? (view === 'categories' ? 'Category archived.' : 'Record deleted.') : 'Changes saved.');
    renderView();
  };
  $('editor').showModal();
}

$('editor-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('editor-submit');
  button.disabled = true;
  $('editor-feedback').textContent = '';
  try {
    await editorAction(Object.fromEntries(new FormData(event.currentTarget)));
  } catch (error) {
    $('editor-feedback').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('editor').addEventListener('click', (event) => {
  if (event.target.closest('[data-close]') && !$('editor-submit').disabled) $('editor').close();
});
$('editor').addEventListener('cancel', (event) => {
  if ($('editor-submit').disabled) event.preventDefault();
});

async function exportCsv(button) {
  button.disabled = true;
  try {
    const { page, ...expenseFilters } = filters;
    const blob = await api('/expenses/export' + params({ ...expenseFilters, month: state.month }), { csv: true });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'expenses-' + state.month + '.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('CSV downloaded.');
  } catch (error) {
    notify(error.message, true);
  } finally {
    button.disabled = false;
  }
}

$('workspace').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.view) return navigate(button.dataset.view);
  const action = button.dataset.action;
  if (action === 'add') return openEditor();
  if (action === 'export') return exportCsv(button);
  if (action === 'retry') return renderView();
  if (['edit', 'delete'].includes(action)) {
    const item = records.find((record) => record._id === button.dataset.id);
    if (item) openEditor(item, action === 'delete');
  }
  if (action === 'next' || action === 'previous') {
    filters.page += action === 'next' ? 1 : -1;
    renderView();
  }
});

$('workspace').addEventListener('change', (event) => {
  if (event.target.form?.id !== 'month-form' || !event.target.validity.valid) return;
  state.month = event.target.value;
  filters.page = 1;
  notify('');
  renderView();
});

$('workspace').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const values = Object.fromEntries(new FormData(form));
  if (form.id === 'filters') {
    if (values.search) values.search = values.search.trim();
    filters = { ...values, page: 1 };
    notify('');
    return renderView();
  }
  if (form.id !== 'profile-form') return;
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const { data } = await api('/users/profile', { method: 'PATCH', body: values });
    setUser(data);
    notify('Profile updated.');
  } catch (error) {
    notify(error.message, true);
  } finally {
    button.disabled = false;
  }
});

async function restoreSession() {
  if (!sessionStorage.getItem(tokenKey)) return signOut();
  try {
    const { data } = await api('/users/profile');
    showWorkspace(data);
  } catch (error) {
    signOut(error.message);
  }
}

restoreSession();
