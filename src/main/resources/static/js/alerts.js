// alerts: over-budget and unusual-expense notices, each can be dismissed

// "2026-11-27T08:00:00" -> "today, 8:00 AM"
function lastCheckedText(iso) {
  if (!iso) return 'Not checked yet';
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return 'Not checked yet';
  const time = when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = when.toDateString();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === new Date().toDateString()) return 'Last checked today, ' + time;
  if (day === yesterday.toDateString()) return 'Last checked yesterday, ' + time;
  return 'Last checked ' + when.getDate() + ' ' + MONTH_NAMES[when.getMonth()].slice(0, 3) + ', ' + time;
}

// the server writes "Rs.52000.00"; show "Rs. 52,000"
const tidyAmounts = (text) => text.replace(/Rs\.?\s?(\d+(?:\.\d+)?)/g, (_, n) => 'Rs. ' + money(Number(n)));

const KINDS = {
  UNUSUAL_EXPENSE: {
    label: '! Unusual expense',
    heading: 'A bigger purchase',
    note: 'This purchase is included in your spending pace. Review it if it looks wrong.',
    action: (alert) => alert.expenseId ? { text: 'View expense', href: 'expense.html?id=' + encodeURIComponent(alert.expenseId) } : null,
  },
  OVER_BUDGET: {
    label: '! Over budget',
    heading: 'Spending too fast',
    note: 'Slowing down now keeps the rest of the month within budget.',
    action: () => ({ text: 'Review budget', href: 'budget.html' }),
  },
};

let active = [];   // alerts still on screen
let burnInfo = null;

function alertCard(alert) {
  const kind = KINDS[alert.type] || KINDS.UNUSUAL_EXPENSE;
  const card = el('section', 'card state-card alert');
  const close = el('button', 'btn btn--ghost', 'Dismiss');
  close.type = 'button';
  const error = el('p', 'error');
  error.hidden = true;
  card.append(el('p', 'label', kind.label), el('h2', 'alert__title', kind.heading), el('p', 'alert__msg', tidyAmounts(alert.message)), el('p', 'card__small', kind.note));
  const action = kind.action(alert);
  if (action) {
    const link = el('a', 'btn', action.text);
    link.href = action.href;
    card.append(link);
  }
  card.append(close, error);

  close.addEventListener('click', async () => {
    close.disabled = true;
    error.hidden = true;
    try {
      try {
        await api('/alerts/' + alert.id + '/dismiss', { method: 'PUT' });
      } catch (err) {
        // 404: the server already removed it (its expense was deleted)
        if (!err || err.status !== 404) throw err;
      }
      card.inert = true; // no clicks while it fades
      card.classList.add('is-leaving');
      active = active.filter((a) => a.id !== alert.id);
      showInfo(burnInfo, active.some((a) => a.type === 'OVER_BUDGET'));
      setTimeout(() => card.remove(), 250);
    } catch (err) {
      if (err && err.status === 401) return;
      close.disabled = false;
      error.textContent = "Couldn't dismiss this alert. Try again.";
      error.hidden = false;
    }
  });
  return card;
}

// the quiet card under the alerts; burn is null when it could not be loaded
function showInfo(burn, hasOverBudget) {
  const info = $('info-card');
  if (hasOverBudget) { info.hidden = true; return; }
  if (burn && !burn.budgetSet) {
    $('info-heading').textContent = 'No budget set';
    $('info-text').textContent = 'Set a monthly budget to get warnings here. Notices appear here; no emails or push notifications.';
  } else if (burn && !burn.overBudget && Number(burn.spentSoFar) < Number(burn.monthlyBudget)) {
    $('info-heading').textContent = 'You are within budget';
    $('info-text').textContent = 'No budget warning today. Notices appear here; no emails or push notifications.';
  } else {
    $('info-heading').textContent = 'No new notices';
    $('info-text').textContent = 'Notices appear here; no emails or push notifications.';
  }
  info.hidden = false;
}

async function load() {
  show('loading');
  try {
    const [data, burn] = await Promise.all([
      api('/alerts/active'),
      api('/expenses/burn-rate').catch(() => null), // the page still works without it
    ]);
    $('sub').textContent = 'Checked daily · ' + lastCheckedText(data.lastChecked);
    active = data.alerts;
    burnInfo = burn;
    $('alert-list').replaceChildren(...active.map(alertCard));
    showInfo(burn, active.some((a) => a.type === 'OVER_BUDGET'));
    show('content');
  } catch (err) {
    if (err && err.status === 401) return;
    const fromApi = err && typeof err.status === 'number';
    showState({
      heading: "Couldn't load your alerts",
      text: fromApi ? err.message : 'Something went wrong. Please try again.',
      button: 'Retry',
      onClick: load,
    });
  }
}

// back from a deleted expense can restore this page from the cache; reload for fresh alerts
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

load();
