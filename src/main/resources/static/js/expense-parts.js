// pieces shared by the add, edit and history pages

const $ = (id) => document.getElementById(id);

function showError(id, message) {
  $(id).textContent = message || '';
  $(id).hidden = !message;
}

// same list as the backend's ExpenseCategories.ALL
const CATEGORIES = ['Food', 'Travel', 'Entertainment', 'Shopping', 'Medical', 'Utilities', 'Other'];
const MAX_AMOUNT = 10000000;
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

const money = (n) => {
  const x = Number(n);
  return Number.isInteger(x)
    ? x.toLocaleString('en-US')
    : x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

function todayISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// 2026-10-24 -> 24 October 2026
function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return d + ' ' + MONTH_NAMES[m - 1] + ' ' + y;
}

const CHECK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10.5 4 4 8-9"/></svg>';
const pad = (n) => String(n).padStart(2, '0');
const thisMonth = () => todayISO().slice(0, 7);

// "2026-11" -> "November 2026"
function monthName(key) {
  const [y, m] = key.split('-').map(Number);
  return MONTH_NAMES[m - 1] + ' ' + y;
}

// small helper so every node is built with textContent, never innerHTML
function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// bottom sheet with a list of choices (the page has a <dialog id="sheet">)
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

// ---------- category dropdown ----------
// open: the other categories list under the chosen one, inside the same box
function makeSelect(root, onChange) {
  let value = CATEGORIES[0];

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'select__btn';
  button.id = root.id + '-btn';
  button.setAttribute('aria-expanded', 'false');
  const text = document.createElement('span');
  button.append(text);
  button.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 7 6 6 6-6"/></svg>');

  const list = document.createElement('div');
  list.className = 'select__list';
  list.hidden = true;

  root.append(button, list);

  function close() {
    root.classList.remove('is-open');
    button.setAttribute('aria-expanded', 'false');
    list.hidden = true;
  }

  function render() {
    text.textContent = value;
    list.replaceChildren();
    for (const name of CATEGORIES) {
      if (name === value) continue;
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'select__option';
      option.textContent = name;
      option.addEventListener('click', () => {
        value = name;
        render();
        close();
        button.focus();
        if (onChange) onChange(name);
      });
      list.append(option);
    }
  }

  button.addEventListener('click', () => {
    const open = list.hidden;
    root.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
    list.hidden = !open;
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !list.hidden) { e.stopPropagation(); close(); button.focus(); }
  });
  document.addEventListener('click', (e) => { if (!root.contains(e.target)) close(); });

  render();
  return {
    get: () => value,
    set: (name) => { value = CATEGORIES.includes(name) ? name : 'Other'; render(); close(); },
  };
}

// date field: the real input sits invisibly over the long date
function wireDate(inputId, textId) {
  const input = $(inputId);
  const refreshMax = () => { input.max = todayISO(); };
  refreshMax();
  const sync = () => { $(textId).textContent = input.value ? longDate(input.value) : 'Pick a date'; };
  input.addEventListener('change', sync);
  input.addEventListener('click', () => { refreshMax(); try { input.showPicker(); } catch { /* not supported */ } });
  return { set: (iso) => { refreshMax(); input.value = iso; sync(); }, refreshMax };
}

// one wording for the add and edit screens
const AMOUNT_MESSAGES = {
  zero: 'Enter an amount greater than zero.',
  max: "Amount can't be more than Rs. " + MAX_AMOUNT.toLocaleString('en-US') + ' (1 crore).',
  format: 'Use numbers only, with up to 2 decimals.',
};

// empty or future dates are rejected before anything is sent
function dateProblem(iso) {
  if (!iso) return 'Please pick a date.';
  return iso > todayISO() ? "Date can't be in the future." : null;
}

function checkAmount(raw) {
  if (raw === '' || /^-\d+(\.\d+)?$/.test(raw)) return 'zero';
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return 'format';
  const n = Number(raw);
  if (n <= 0) return 'zero';
  return n > MAX_AMOUNT ? 'max' : null;
}

// loading / state / content blocks used by the simple one-card pages
function show(block) {
  for (const id of ['loading', 'state', 'content']) $(id).hidden = id !== block;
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
