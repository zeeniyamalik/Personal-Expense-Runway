// set or change the budget for this month or next: ?month=YYYY-MM

const $ = (id) => document.getElementById(id);

const MAX_AMOUNT = 10000000;
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

// whole amounts have no decimals; others always show 2, so 1234.5 is "1,234.50"
const money = (n) => {
  const x = Math.round(Number(n) * 100) / 100;
  return Number.isInteger(x)
    ? x.toLocaleString('en-US')
    : x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const pad = (n) => String(n).padStart(2, '0');

const monthParam = new URLSearchParams(location.search).get('month') || '';
let saving = false;
let spentSoFar = 0;

function show(block) {
  for (const id of ['loading', 'state', 'form-card', 'confirm-card']) $(id).hidden = id !== block;
}

function showState({ heading, text, button, href }) {
  $('state-heading').textContent = heading;
  $('state-text').textContent = text;
  const link = $('state-button');
  link.textContent = button;
  link.href = href || '#';
  link.onclick = href ? null : (e) => { e.preventDefault(); load(); };
  show('state');
}

function showError(id, message) {
  $(id).textContent = message || '';
  $(id).hidden = !message;
}

// the budget for this month, or null when there is none yet
async function getBudgetOrNull() {
  try {
    return await api('/budgets/' + monthParam);
  } catch (err) {
    if (err && err.status === 404) return null;
    throw err;
  }
}

// digits only, optional 1,000 style commas, up to 2 decimals; anything else (1e5, 0x10, 1,0,0) is NaN
const AMOUNT_FORMAT = /^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/;
function parseAmount(text) {
  const trimmed = text.trim();
  return AMOUNT_FORMAT.test(trimmed) ? Number(trimmed.replace(/,/g, '')) : NaN;
}

// returns the amount, or sets the error line and returns null
function readAmount() {
  const text = $('amount').value;
  if (text.trim() === '') return fail('Enter a budget amount.');
  const amount = parseAmount(text);
  if (Number.isNaN(amount)) return fail('Use numbers only, like 30000 or 1500.50.');
  if (amount <= 0) return fail('Enter an amount greater than zero.');
  if (amount > MAX_AMOUNT) return fail("Amount can't be more than Rs. 10,000,000 (1 crore).");
  return amount;
}

// a budget under what is already spent is allowed, but the user is told first
function updateSpentWarning() {
  const amount = parseAmount($('amount').value);
  const under = spentSoFar > 0 && amount > 0 && amount < spentSoFar;
  $('spent-warning-text').textContent = under
    ? "You've already spent Rs. " + money(spentSoFar) + ' this month. This budget will show as exceeded.'
    : '';
  $('spent-warning').hidden = !under;
}

function fail(message) {
  showError('error', message);
  return null;
}

async function load() {
  show('loading');

  try {
    // the server's own date decides which months can be changed
    const burn = await api('/expenses/burn-rate');
    const [year, month] = burn.today.split('-').map(Number);
    const thisKey = year + '-' + pad(month);
    const nextKey = (month === 12 ? year + 1 : year) + '-' + pad(month === 12 ? 1 : month + 1);

    // only this month and next month can be changed
    if (monthParam !== thisKey && monthParam !== nextKey) return location.replace('budget.html');

    const existing = await getBudgetOrNull();
    const [y, m] = monthParam.split('-').map(Number);
    const monthName = MONTH_NAMES[m - 1];
    const isThisMonth = monthParam === thisKey;

    if (isThisMonth) {
      $('title').textContent = existing ? 'Edit your budget' : 'Set your budget';
      $('subline').textContent = existing ? 'Change what you can spend this month.' : 'Choose what you can spend this month.';
    } else {
      $('title').textContent = "Next month's budget";
      $('subline').textContent = 'Plan ' + monthName + ' before it starts.';
    }
    document.title = $('title').textContent + ' | Expense Runway';
    $('month-label').textContent = monthName + ' ' + y;
    $('save').textContent = existing ? 'Save changes' : 'Save budget';
    $('amount').value = existing ? String(Number(existing.amount)) : '';
    $('remove').hidden = !existing;
    $('confirm-text').textContent = isThisMonth
      ? 'Your daily allowance and runway for ' + monthName + ' will stop showing until you set a new budget.'
      : 'The ' + monthName + ' budget will be removed. You can set a new one any time.';
    show('form-card');

    $('form').onsubmit = (e) => { e.preventDefault(); save(existing !== null); };
    // only this month has spending to compare with
    spentSoFar = isThisMonth ? Number(burn.spentSoFar) : 0;
    $('amount').oninput = () => { showError('error', ''); updateSpentWarning(); };
    updateSpentWarning(); // the prefilled amount may already be under the spending
    $('remove').onclick = () => { showError('confirm-error', ''); show('confirm-card'); window.scrollTo(0, 0); };
    $('cancel-remove').onclick = () => show('form-card');
    $('confirm-remove').onclick = remove;
  } catch (err) {
    // a 401 is already on its way to the login page
    if (err && err.status === 401) return;
    const fromApi = err && typeof err.status === 'number';
    showState({
      heading: "Couldn't load this budget",
      text: fromApi ? err.message : 'Something went wrong. Please try again.',
      button: 'Retry',
    });
  }
}

async function save(exists) {
  if (saving) return;
  const amount = readAmount();
  if (amount === null) return;

  saving = true;
  $('save').disabled = true;
  showError('error', '');
  try {
    if (exists) {
      await api('/budgets/' + monthParam, { method: 'PUT', body: { month: monthParam, amount } });
    } else {
      await api('/budgets', { method: 'POST', body: { month: monthParam, amount } });
    }
    location.href = 'budget.html';
  } catch (err) {
    if (err && err.status === 401) return;
    const fromApi = err && typeof err.status === 'number';
    const fieldMessage = fromApi && err.fieldErrors ? err.fieldErrors.amount : '';
    showError('error', fieldMessage || (fromApi ? err.message : 'Something went wrong. Please try again.'));
    saving = false;
    $('save').disabled = false;
  }
}

async function remove() {
  if (saving) return;
  saving = true;
  $('confirm-remove').disabled = true;
  showError('confirm-error', '');
  try {
    await api('/budgets/' + monthParam, { method: 'DELETE' });
    location.href = 'budget.html';
  } catch (err) {
    if (err && err.status === 401) return;
    const fromApi = err && typeof err.status === 'number';
    showError('confirm-error', fromApi ? err.message : 'Something went wrong. Please try again.');
    saving = false;
    $('confirm-remove').disabled = false;
  }
}

load();
