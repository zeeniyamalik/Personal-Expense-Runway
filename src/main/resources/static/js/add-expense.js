// add expense: sentence or manual entry, review, then one save path

const $ = (id) => document.getElementById(id);

// same list as the backend's ExpenseCategories.ALL
const CATEGORIES = ['Food', 'Travel', 'Entertainment', 'Shopping', 'Medical', 'Utilities', 'Other'];
const MAX_AMOUNT = 10000000;
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

const VIEWS = {
  sentence: { id: 'view-sentence', title: 'Add expense', sub: 'Capture it while it is fresh.', back: true },
  manual: { id: 'view-manual', title: 'Add expense manually', sub: 'Enter the amount, then the details.', back: true },
  review: { id: 'view-review', title: 'Review expense', sub: 'Check the details before saving.', back: true },
  saved: { id: 'view-saved', title: 'Expense saved', sub: '', back: false },
  notsaved: { id: 'view-notsaved', title: 'Expense not saved', sub: "We couldn't save this expense. Your details are still here.", back: false },
  invalid: { id: 'view-invalid', title: 'Invalid amount', sub: '', back: false },
};

// what is being added; source is where Edit details goes back to
let draft = { amount: '', category: 'Food', note: '', date: '', categoryChanged: false, source: 'manual' };
let current = 'sentence';
let invalidReturn = 'manual';
let saving = false;
let aiDown = false;

const money = (n) => {
  const x = Number(n);
  return Number.isInteger(x)
    ? x.toLocaleString('en-IN')
    : x.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

function showError(id, message) {
  $(id).textContent = message || '';
  $(id).hidden = !message;
}

function showView(name) {
  current = name;
  const v = VIEWS[name];
  for (const key in VIEWS) $(VIEWS[key].id).hidden = key !== name;
  $('title').textContent = v.title;
  $('subline').textContent = v.sub;
  $('back').hidden = !v.back;
  document.title = v.title + ' | Expense Runway';
  window.scrollTo(0, 0);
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

const reviewCategory = makeSelect($('review-category'), () => {
  draft.categoryChanged = false;
  $('review-filed').hidden = true;
});
const manualCategory = makeSelect($('manual-category'));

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

const reviewDate = wireDate('review-date', 'review-date-text');
const manualDate = wireDate('manual-date', 'manual-date-text');

// ---------- the invalid amount card ----------
const AMOUNT_PROBLEMS = {
  zero: 'Enter an amount greater than zero. Nothing has been saved.',
  max: "Amount can't be more than Rs. 10,000,000 (1 crore). Nothing has been saved.",
  format: 'Use numbers only, with up to 2 decimals. Nothing has been saved.',
  undetected: "We couldn't find an amount in that. Nothing has been saved.",
};

// the backend's amount messages as a reason code, or null for anything else
function serverAmountReason(message) {
  const m = (message || '').toLowerCase();
  if (m.includes('more than rs')) return 'max';
  if (m.includes('valid amount')) return 'undetected';
  if (m.includes('greater than 0')) return 'zero';
  return null;
}

function checkAmount(raw) {
  if (raw === '' || /^-\d+(\.\d+)?$/.test(raw)) return 'zero';
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return 'format';
  const n = Number(raw);
  if (n <= 0) return 'zero';
  return n > MAX_AMOUNT ? 'max' : null;
}

function showInvalid(reason, returnTo) {
  invalidReturn = returnTo;
  $('invalid-text').textContent = AMOUNT_PROBLEMS[reason];
  showView('invalid');
  $('invalid-btn').focus();
}

$('invalid-btn').addEventListener('click', () => {
  if (invalidReturn === 'sentence') {
    showView('sentence');
    $('sentence').focus();
  } else {
    openManual(false);
    $('manual-amount').focus();
  }
});

// ---------- 1. sentence ----------
$('sentence-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  showError('sentence-error', '');
  const text = $('sentence').value.trim();
  if (!text) {
    showError('sentence-error', 'Please describe your expense.');
    $('sentence').focus();
    return;
  }

  const button = $('review-btn');
  button.disabled = true;
  button.textContent = 'Reading…';
  try {
    const p = await api('/expenses/parse/preview', { method: 'POST', body: { userInput: text } });
    draft = {
      amount: p.amount,
      category: p.category,
      note: p.note || '',
      date: p.date,
      categoryChanged: p.categoryChanged,
      source: 'sentence',
    };
    openReview();
  } catch (err) {
    if (err.status === 503) {
      openOops();
    } else if (err.status === 400 && serverAmountReason(err.message)) {
      showInvalid(serverAmountReason(err.message), 'sentence');
    } else {
      showError('sentence-error', err.message);
    }
  } finally {
    button.disabled = false;
    button.textContent = 'Review expense →';
  }
});

$('sentence').addEventListener('input', () => showError('sentence-error', ''));

// ---------- 2. review ----------
function openReview() {
  $('review-amount').textContent = 'Rs ' + money(draft.amount);
  reviewCategory.set(draft.category);
  $('review-note').value = draft.note;
  reviewDate.set(draft.date || todayISO());
  showError('review-error', '');

  const filed = draft.categoryChanged;
  $('review-filed').textContent = filed ? 'We filed this under ' + reviewCategory.get() + '.' : '';
  $('review-filed').hidden = !filed;
  showView('review');
}

$('review-form').addEventListener('submit', (e) => {
  e.preventDefault();
  draft.category = reviewCategory.get();
  draft.note = $('review-note').value.trim();
  reviewDate.refreshMax();
  draft.date = $('review-date').value;
  if (!draft.date) {
    showError('review-error', 'Please pick a date.');
    return;
  }
  save('review-error', $('confirm-btn'), 'Confirm & save');
});

// ---------- 3. manual ----------
// fresh: start empty with today's date; otherwise keep what the draft holds
function openManual(fresh, unavailable = aiDown) {
  if (fresh) draft = { amount: '', category: 'Food', note: '', date: '', categoryChanged: false, source: 'manual' };
  $('manual-amount').value = draft.amount === '' ? '' : String(draft.amount);
  manualCategory.set(draft.category);
  $('manual-note').value = draft.note;
  manualDate.set(draft.date || todayISO());
  showError('manual-error', '');

  $('manual-banner').hidden = !unavailable;
  const toSentence = $('to-sentence');
  toSentence.disabled = !!unavailable;
  showView('manual');
}

$('manual-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const raw = $('manual-amount').value.trim().replace(/,/g, '');
  draft.source = 'manual';
  draft.amount = raw;
  draft.category = manualCategory.get();
  draft.note = $('manual-note').value.trim();
  manualDate.refreshMax();
  draft.date = $('manual-date').value;

  const problem = checkAmount(raw);
  if (problem) {
    showInvalid(problem, 'manual');
    return;
  }
  if (!draft.date) {
    showError('manual-error', 'Please pick a date.');
    return;
  }
  draft.amount = Number(raw);
  save('manual-error', $('save-btn'), 'Save expense');
});

$('to-manual').addEventListener('click', () => openManual(true));
$('to-sentence').addEventListener('click', () => { showView('sentence'); $('sentence').focus(); });

// ---------- save ----------
async function save(errorId, button, label) {
  if (saving) return;
  saving = true;
  button.disabled = true;
  button.textContent = 'Saving…';
  showError(errorId, '');
  try {
    await api('/expenses', {
      method: 'POST',
      body: { category: draft.category, amount: Number(draft.amount), date: draft.date, note: draft.note || null },
    });
    $('saved-text').textContent = 'Your ' + draft.category.toLowerCase() + ' expense of ' + money(draft.amount) + ' has been saved.';
    showView('saved');
  } catch (err) {
    const fields = err.fieldErrors || {};
    if (err.status === 400 && fields.amount) {
      draft.source = 'manual';
      showInvalid(serverAmountReason(fields.amount) || 'zero', 'manual');
    } else if (err.status === 400 && (fields.date || fields.note || /future/i.test(err.message))) {
      // fixable on the form that is open
      if (current === 'notsaved') {
        showError('notsaved-error', (fields.date || fields.note || err.message) + ' Use Edit details to fix it.');
      } else {
        showError(errorId, fields.date || fields.note || err.message);
      }
    } else {
      openNotSaved(saveFailure(err));
    }
  } finally {
    saving = false;
    button.disabled = false;
    button.textContent = label;
  }
}

// ---------- 5. not saved ----------
// say why; retry only where trying again could work
function saveFailure(err) {
  if (err.status === 0) return { text: "We can't reach the server. Check your connection, then try again.", retry: true };
  if (err.status === 429) return { text: 'Too many requests. Wait a moment, then try again.', retry: true };
  if (err.status >= 500) return { text: 'Something went wrong on our side. Please try again in a moment.', retry: true };
  if (err.status === 409) return { text: 'This expense already exists.', retry: false };
  return { text: err.message || 'This expense could not be saved.', retry: false };
}

function openNotSaved(failure) {
  $('notsaved-reason').textContent = failure.text;
  $('retry-btn').hidden = !failure.retry;
  $('notsaved-amount').textContent = 'Rs ' + money(draft.amount);
  $('notsaved-category').textContent = draft.category;
  $('notsaved-note').textContent = draft.note || '—';
  $('notsaved-date').textContent = draft.date ? longDate(draft.date) : '—';
  showError('notsaved-error', '');
  showView('notsaved');
}

$('retry-btn').addEventListener('click', () => save('notsaved-error', $('retry-btn'), 'Try saving again'));
$('edit-btn').addEventListener('click', () => {
  if (draft.source === 'sentence') openReview();
  else openManual(false);
});

// ---------- AI unavailable ----------
// the rest of the page can't be reached while the popup is open
function setOops(open) {
  $('oops').hidden = !open;
  document.querySelector('.app').inert = open;
  document.querySelector('.tabbar').inert = open;
}

function openOops() {
  setOops(true);
  $('oops-close').focus();
}

function closeOops() {
  setOops(false);
  $('sentence').focus();
}

$('oops-close').addEventListener('click', closeOops);
$('oops-manual').addEventListener('click', () => {
  aiDown = true;
  setOops(false);
  openManual(true, true);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('oops').hidden) closeOops(); });

// back arrow: review goes to the sentence, everything else leaves the flow
$('back').addEventListener('click', (e) => {
  if (current === 'review') {
    e.preventDefault();
    showView('sentence');
  }
});

showView('sentence');
