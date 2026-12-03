// add expense: sentence or manual entry, review, then one save path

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

const reviewCategory = makeSelect($('review-category'), () => {
  draft.categoryChanged = false;
  $('review-filed').hidden = true;
});
const manualCategory = makeSelect($('manual-category'));

const reviewDate = wireDate('review-date', 'review-date-text');
const manualDate = wireDate('manual-date', 'manual-date-text');

// ---------- the invalid amount card ----------
const AMOUNT_PROBLEMS = {
  zero: AMOUNT_MESSAGES.zero + ' Nothing has been saved.',
  max: AMOUNT_MESSAGES.max + ' Nothing has been saved.',
  format: AMOUNT_MESSAGES.format + ' Nothing has been saved.',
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
  $('review-amount').textContent = 'Rs. ' + money(draft.amount);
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
  if (dateProblem(draft.date)) {
    showError('review-error', dateProblem(draft.date));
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
  if (dateProblem(draft.date)) {
    showError('manual-error', dateProblem(draft.date));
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
  $('notsaved-amount').textContent = 'Rs. ' + money(draft.amount);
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
