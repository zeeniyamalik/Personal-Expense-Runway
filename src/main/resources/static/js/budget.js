// budget screen: this month's budget, next month's, and the way to history

const $ = (id) => document.getElementById(id);

// whole amounts have no decimals; others always show 2, so 26500.5 is "26,500.50"
const money = (n) => {
  const x = Math.round(Number(n) * 100) / 100;
  return Number.isInteger(x)
    ? x.toLocaleString('en-US')
    : x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

const pad = (n) => String(n).padStart(2, '0');
const monthKey = (year, month) => year + '-' + pad(month); // month is 1 to 12

// the screen shows one block at a time
function show(block) {
  for (const id of ['loading', 'state', 'budget']) $(id).hidden = id !== block;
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

// the next month's budget, or null when there is none yet
async function getBudgetOrNull(key) {
  try {
    return await api('/budgets/' + key);
  } catch (err) {
    if (err && err.status === 404) return null;
    throw err;
  }
}

async function load() {
  show('loading');
  $('history-link').hidden = true;

  try {
    // the server's own date decides which month is "this month"
    const burn = await api('/expenses/burn-rate');
    const [year, month] = burn.today.split('-').map(Number);
    const thisKey = monthKey(year, month);
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextKey = monthKey(nextYear, nextMonth);
    const nextName = MONTH_NAMES[nextMonth - 1];

    $('subline').textContent = MONTH_NAMES[month - 1] + ' ' + year;
    $('history-link').hidden = false;

    if (!burn.budgetSet) {
      return showState({
        heading: 'No budget set',
        text: 'Set a monthly budget to see your daily allowance and how long your money lasts.',
        button: 'Set budget',
        href: 'budget-edit.html?month=' + thisKey,
      });
    }

    const budget = Number(burn.monthlyBudget);
    const spent = Number(burn.spentSoFar);
    const used = Math.floor((spent / budget) * 100);

    $('month-label').textContent = MONTH_NAMES[month - 1] + ' budget';
    $('amount').textContent = 'Rs. ' + money(budget);
    // spent == budget reads "Budget reached", like Home
    $('left').textContent = spent > budget
      ? 'Rs. ' + money(spent - budget) + ' over budget'
      : spent === budget ? 'Budget reached' : 'Rs. ' + money(budget - spent) + ' left to spend';
    // at or over the budget: the percentage, the line above the bar and the bar turn red
    for (const id of ['used', 'left', 'bar-fill']) $(id).classList.toggle('is-over', spent >= budget);
    $('bar-fill').style.width = Math.min(used, 100) + '%';
    $('bar').setAttribute('aria-valuenow', Math.min(used, 100));
    $('spent').textContent = money(spent) + ' spent';
    $('used').textContent = used + '% used';
    $('edit-button').href = 'budget-edit.html?month=' + thisKey;

    // if only this lookup fails, the rest of the page stays and just this card shows a retry
    let next = null;
    let nextFailed = false;
    try {
      next = await getBudgetOrNull(nextKey);
    } catch {
      nextFailed = true;
    }
    $('next-heading').textContent = 'Plan ' + nextName;
    const nextButton = $('next-button');
    if (nextFailed) {
      $('next-text').textContent = "Couldn't load the " + nextName + ' budget.';
      nextButton.textContent = 'Try again';
      nextButton.href = '#';
      nextButton.onclick = (e) => { e.preventDefault(); load(); };
    } else {
      $('next-text').textContent = next
        ? nextName + ' budget is Rs. ' + money(next.amount) + '.'
        : nextName + ' has no budget yet. Set it before the month starts.';
      nextButton.textContent = next ? 'Edit ' + nextName + ' budget' : 'Set ' + nextName + ' budget';
      nextButton.href = 'budget-edit.html?month=' + nextKey;
      nextButton.onclick = null;
    }

    show('budget');
  } catch (err) {
    // a 401 is already on its way to the login page
    if (err && err.status === 401) return;
    const fromApi = err && typeof err.status === 'number';
    showState({
      heading: "Couldn't load your budget",
      text: fromApi ? err.message : 'Something went wrong. Please try again.',
      button: 'Retry',
    });
  }
}

load();
