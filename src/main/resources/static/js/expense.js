// one expense: details, edit and delete

const VIEWS = {
  loading: { id: 'view-loading', title: 'Expense details', sub: '', back: true },
  state: { id: 'view-state', title: '', sub: '', back: true },
  details: { id: 'view-details', title: 'Expense details', sub: '', back: true },
  edit: { id: 'view-edit', title: 'Edit expense', sub: 'Change anything, then save.', back: true },
  confirm: { id: 'view-confirm', title: 'Expense details', sub: '', back: true },
};

const id = new URLSearchParams(location.search).get('id');
let expense = null;
let current = 'loading';
let busy = false;

const category = makeSelect($('category-input'));
const date = wireDate('date-input', 'date-text');

function showView(name) {
  current = name;
  const v = VIEWS[name];
  for (const key in VIEWS) $(VIEWS[key].id).hidden = key !== name;
  if (v.title) $('title').textContent = v.title;
  $('subline').textContent = v.sub;
  document.title = (v.title || $('title').textContent) + ' | Expense Runway';
  window.scrollTo(0, 0);
}

// the one-card states: expense gone, or the page could not load
function showState({ title, heading, text, button, href, onClick }) {
  $('title').textContent = title;
  $('state-heading').textContent = heading;
  $('state-text').textContent = text;
  const link = $('state-button');
  link.textContent = button;
  link.href = href || '#';
  link.onclick = href ? null : (e) => { e.preventDefault(); onClick(); };
  showView('state');
}

function showNotFound() {
  showState({
    title: 'Expense not found',
    heading: 'This expense no longer exists',
    text: 'It may have been deleted.',
    button: 'Back to history',
    href: 'history.html',
  });
}

// ---------- details ----------
function fillDetails() {
  $('amount').textContent = 'Rs. ' + money(expense.amount);
  $('category').textContent = expense.category;
  $('note').textContent = expense.note || '—';
  $('date').textContent = longDate(expense.date);
}

async function load() {
  if (!/^\d+$/.test(id || '')) return showNotFound();
  showView('loading');
  try {
    expense = await api('/expenses/' + id);
    fillDetails();
    $('saved-note').hidden = true;
    showView('details');
  } catch (err) {
    // a 401 is already on its way to the login page
    if (err && err.status === 401) return;
    if (err && err.status === 404) return showNotFound();
    const fromApi = err && typeof err.status === 'number';
    showState({
      title: "Couldn't load",
      heading: "Couldn't load this expense",
      text: fromApi ? err.message : 'Something went wrong. Please try again.',
      button: 'Retry',
      onClick: load,
    });
  }
}

// ---------- edit ----------
$('edit-btn').addEventListener('click', () => {
  $('amount-input').value = String(Number(expense.amount));
  category.set(expense.category);
  $('note-input').value = expense.note || '';
  date.set(expense.date);
  showError('amount-error', '');
  showError('edit-error', '');
  showView('edit');
  $('amount-input').focus();
});

function cancelEdit() {
  showView('details');
  $('edit-btn').focus();
}
$('cancel-btn').addEventListener('click', cancelEdit);

$('edit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  showError('amount-error', '');
  showError('edit-error', '');

  const raw = $('amount-input').value.trim().replace(/,/g, '');
  const problem = checkAmount(raw);
  if (problem) {
    showError('amount-error', AMOUNT_MESSAGES[problem]);
    $('amount-input').focus();
    return;
  }
  date.refreshMax();
  if (dateProblem($('date-input').value)) {
    showError('edit-error', dateProblem($('date-input').value));
    return;
  }

  busy = true;
  const button = $('save-btn');
  button.disabled = true;
  button.textContent = 'Saving…';
  try {
    expense = await api('/expenses/' + id, {
      method: 'PUT',
      body: {
        category: category.get(),
        amount: Number(raw),
        date: $('date-input').value,
        note: $('note-input').value.trim() || null,
      },
    });
    fillDetails();
    $('saved-note').hidden = false;
    showView('details');
    $('edit-btn').focus();
  } catch (err) {
    if (err && err.status === 401) return;
    const fields = (err && err.fieldErrors) || {};
    if (err && err.status === 404) {
      showNotFound();
    } else if (fields.amount) {
      showError('amount-error', fields.amount);
    } else {
      showError('edit-error', fields.date || fields.note || fields.category || (err && err.message) || 'Something went wrong. Please try again.');
    }
  } finally {
    busy = false;
    button.disabled = false;
    button.textContent = 'Save changes';
  }
});

// ---------- delete ----------
// back button after a delete can restore this page from the cache; reload shows the real state
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

$('delete-btn').addEventListener('click', () => {
  $('confirm-text').textContent = 'Rs. ' + money(expense.amount) + ' for ' + (expense.note || expense.category.toLowerCase())
    + ' on ' + longDate(expense.date) + ' will be removed. This can\'t be undone.';
  showError('confirm-error', '');
  showView('confirm');
  $('cancel-delete').focus();
});

$('cancel-delete').addEventListener('click', () => {
  showView('details');
  $('delete-btn').focus();
});

$('confirm-delete').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  const button = $('confirm-delete');
  button.disabled = true;
  button.textContent = 'Deleting…';
  showError('confirm-error', '');
  try {
    await api('/expenses/' + id, { method: 'DELETE' });
    location.replace('history.html?deleted=1');
  } catch (err) {
    if (err && err.status === 401) return;
    busy = false;
    button.disabled = false;
    button.textContent = 'Delete expense';
    if (err && err.status === 404) return showNotFound();
    showError('confirm-error', (err && err.message) || 'Something went wrong. Please try again.');
  }
});

// back arrow: edit and delete go back to the details, everything else leaves the page
$('back').addEventListener('click', (e) => {
  if (current === 'edit') {
    e.preventDefault();
    cancelEdit();
  } else if (current === 'confirm') {
    e.preventDefault();
    $('cancel-delete').click();
  }
});

load();
