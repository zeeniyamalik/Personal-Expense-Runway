// history: month and category come from the server, search runs in the browser

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STORE_KEY = 'runway.history';
const CHECK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10.5 4 4 8-9"/></svg>';

const pad = (n) => String(n).padStart(2, '0');
const thisMonth = () => todayISO().slice(0, 7);

// month is "2026-11" or "all"; category is "" for all
let filters = { month: thisMonth(), category: '' };
let expenses = [];
let months = null;
let requestId = 0;
let loaded = false; // true once the current filters have a list on screen

try {
  const saved = JSON.parse(sessionStorage.getItem(STORE_KEY));
  if (saved && /^(all|\d{4}-(0[1-9]|1[0-2]))$/.test(saved.month) && (saved.category === '' || CATEGORIES.includes(saved.category))) {
    filters = { month: saved.month, category: saved.category };
  }
} catch { /* start with the defaults */ }

function saveFilters() {
  try { sessionStorage.setItem(STORE_KEY, JSON.stringify(filters)); } catch { /* not saved */ }
}

// "2026-11" -> "November 2026"
function monthName(key) {
  const [y, m] = key.split('-').map(Number);
  return MONTH_NAMES[m - 1] + ' ' + y;
}

const round2 = (n) => Math.round(n * 100) / 100;
const total = (list) => round2(list.reduce((sum, e) => sum + Number(e.amount), 0));
const count = (n) => n + (n === 1 ? ' expense' : ' expenses');

// small helper so every node is built with textContent, never innerHTML
function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function show(block) {
  for (const id of ['loading', 'state', 'list']) $(id).hidden = id !== block;
}

function showState({ heading, text, button, href, onClick }) {
  $('state-heading').textContent = heading;
  $('state-text').textContent = text;
  const link = $('state-button');
  link.textContent = button;
  link.href = href || '#';
  link.onclick = href ? null : (e) => { e.preventDefault(); onClick(); };
  show('state');
}

// ---------- day labels ----------
function dayLabel(iso) {
  const today = todayISO();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayISO = yesterday.getFullYear() + '-' + pad(yesterday.getMonth() + 1) + '-' + pad(yesterday.getDate());
  if (iso === today) return 'Today';
  if (iso === yesterdayISO) return 'Yesterday';

  const [y, m, d] = iso.split('-').map(Number);
  const label = WEEKDAYS[new Date(y, m - 1, d).getDay()] + ' ' + d + ' ' + SHORT_MONTHS[m - 1];
  return y === Number(today.slice(0, 4)) ? label : label + ' ' + y;
}

// ---------- the list ----------
function matches(expense, query) {
  const [y, m, d] = expense.date.split('-').map(Number);
  const text = [expense.note, expense.category, expense.date, longDate(expense.date), d + ' ' + SHORT_MONTHS[m - 1] + ' ' + y]
    .filter(Boolean).join(' ').toLowerCase();
  return text.includes(query);
}

function row(expense) {
  const link = el('a', 'row');
  link.href = 'expense.html?id=' + encodeURIComponent(expense.id);
  link.append(el('span', 'row__note', expense.note || expense.category));
  if (expense.note) link.append(el('span', 'row__cat', expense.category));
  link.append(el('span', 'row__amount', 'Rs. ' + money(expense.amount)));
  return link;
}

function dayGroup(iso, items) {
  const group = el('section', 'day');
  const head = el('div', 'day__head');
  head.append(el('h2', 'day__name', dayLabel(iso)), el('span', 'day__total', 'Rs. ' + money(total(items))));
  const card = el('div', 'card day__card');
  card.append(...items.map(row));
  group.append(head, card);
  return group;
}

// month and category pills
function renderFilters() {
  $('month-label').textContent = filters.month === 'all' ? 'All time' : monthName(filters.month);
  $('category-label').textContent = filters.category || 'All categories';
  $('category-pill').classList.toggle('is-set', filters.category !== '');
}

function render() {
  const query = $('search').value.trim().toLowerCase();
  const shown = query ? expenses.filter((e) => matches(e, query)) : expenses;

  renderFilters();
  $('summary').textContent = shown.length === 0 ? '' : count(shown.length) + ' · Rs. ' + money(total(shown));

  if (shown.length === 0) return showEmpty(query !== '' || filters.category !== '');

  // the server sends newest first, so each day's expenses already sit together
  const days = new Map();
  for (const e of shown) {
    if (!days.has(e.date)) days.set(e.date, []);
    days.get(e.date).push(e);
  }
  $('list').replaceChildren(...[...days].map(([iso, items]) => dayGroup(iso, items)));
  show('list');
}

function showEmpty(filtered) {
  if (filtered) {
    return showState({
      heading: 'No matches',
      text: 'Nothing in ' + (filters.month === 'all' ? 'your history' : monthName(filters.month)) + ' fits that search or category.',
      button: 'Clear filters',
      onClick: () => { $('search').value = ''; filters.category = ''; saveFilters(); load(); },
    });
  }
  if (filters.month === 'all') {
    return showState({ heading: 'No expenses yet', text: 'Add your first expense to start tracking.', button: 'Add expense', href: 'add-expense.html' });
  }
  showState({
    heading: 'No expenses in ' + monthName(filters.month),
    text: 'Pick another month, or add an expense.',
    button: 'Add expense',
    href: 'add-expense.html',
  });
}

// ---------- loading ----------
function path() {
  const query = new URLSearchParams();
  if (filters.category) query.set('category', filters.category);
  if (filters.month !== 'all') {
    const [y, m] = filters.month.split('-').map(Number);
    query.set('from', filters.month + '-01');
    query.set('to', filters.month + '-' + pad(new Date(y, m, 0).getDate()));
  }
  const text = query.toString();
  return '/expenses' + (text ? '?' + text : '');
}

async function load() {
  const mine = ++requestId;
  $('summary').textContent = '';
  renderFilters();
  loaded = false;
  show('loading');

  try {
    const list = await api(path());
    if (mine !== requestId) return; // a newer filter is already loading
    expenses = list;
    loaded = true;
    render();
  } catch (err) {
    if (mine !== requestId) return;
    // a 401 is already on its way to the login page
    if (err && err.status === 401) return;
    const fromApi = err && typeof err.status === 'number';
    showState({
      heading: "Couldn't load your expenses",
      text: fromApi ? err.message : 'Something went wrong. Please try again.',
      button: 'Retry',
      onClick: load,
    });
  }
}

// ---------- pickers ----------
function openSheet(title, options, selected, onPick) {
  $('sheet-title').textContent = title;
  $('sheet-list').replaceChildren(...options.map((option) => {
    const item = document.createElement('li');
    const button = el('button', 'sheet__opt', option.label);
    button.type = 'button';
    if (option.value === selected) {
      button.setAttribute('aria-current', 'true');
      button.insertAdjacentHTML('beforeend', CHECK);
    }
    button.addEventListener('click', () => {
      $('sheet').close();
      onPick(option.value);
    });
    item.append(button);
    return item;
  }));
  $('sheet').showModal();
}

// months that have expenses, newest first; this month is always there
async function loadMonths() {
  try {
    const summary = await api('/expenses/summary/monthly');
    months = summary.map((s) => String(s.month)).sort().reverse();
  } catch {
    months = null;
  }
}

function monthOptions() {
  let keys = months ? [...months] : [];
  if (!months) {
    // fall back to the last 12 months
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.push(d.getFullYear() + '-' + pad(d.getMonth() + 1));
    }
  }
  for (const key of [thisMonth(), filters.month]) {
    if (key !== 'all' && !keys.includes(key)) keys.push(key);
  }
  keys = [...new Set(keys)].sort().reverse();
  return [{ label: 'All time', value: 'all' }, ...keys.map((key) => ({ label: monthName(key), value: key }))];
}

$('month-pill').addEventListener('click', async () => {
  if (!months) await loadMonths(); // retry if the first try had not finished or failed
  openSheet('Month', monthOptions(), filters.month, (value) => {
    filters.month = value;
    saveFilters();
    load();
  });
});

$('category-pill').addEventListener('click', () => {
  const options = [{ label: 'All categories', value: '' }, ...CATEGORIES.map((c) => ({ label: c, value: c }))];
  openSheet('Category', options, filters.category, (value) => {
    filters.category = value;
    saveFilters();
    load();
  });
});

// a tap on the dim area closes the sheet
$('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) $('sheet').close(); });

$('search-form').addEventListener('submit', (e) => e.preventDefault());
$('search').addEventListener('input', () => { if (loaded) render(); });

// ---------- start ----------
// Back from an edited or deleted expense can restore this page from the cache; reload for fresh data
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

// after a delete, expense.html sends the user back here
if (new URLSearchParams(location.search).has('deleted')) {
  $('deleted').hidden = false;
  setTimeout(() => $('deleted').classList.add('is-leaving'), 2500);
  setTimeout(() => { $('deleted').hidden = true; }, 3000);
  history.replaceState(null, '', 'history.html');
}

loadMonths();
load();
