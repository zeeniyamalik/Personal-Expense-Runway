// home screen: picks one of the states from the burn-rate numbers

const $ = (id) => document.getElementById(id);

const money = (n) => Math.round(Number(n)).toLocaleString('en-IN');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

// the screen shows one block at a time
function show(block) {
  for (const id of ['loading', 'state', 'runway']) $(id).hidden = id !== block;
}

// the one-card states: heading, text and one button
function showState({ title, heading, text, button, href }) {
  $('title').textContent = title;
  $('subline').textContent = 'Expense Runway';
  $('state-heading').textContent = heading;
  $('state-text').textContent = text;
  const link = $('state-button');
  link.textContent = button;
  link.href = href || '#';
  link.onclick = href ? null : (e) => { e.preventDefault(); load(); };
  show('state');
}

function showRunway(burn, today, alertCount, expenses, categories) {
  const budget = Number(burn.monthlyBudget);
  const spent = Number(burn.spentSoFar);
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const daysLeft = lastDay.getDate() - today.getDate() + 1;

  $('title').textContent = 'Your runway';
  $('subline').textContent = MONTH_NAMES[today.getMonth()] + ' ' + today.getFullYear();

  $('status').textContent = 'On track · through ' + MONTHS[today.getMonth()] + ' ' + lastDay.getDate();
  $('remaining').textContent = money(budget - spent);
  $('of-budget').textContent = 'Remaining of ' + money(budget);
  const used = Math.floor((spent / budget) * 100);
  $('bar-fill').style.width = Math.min(used, 100) + '%';
  $('bar').setAttribute('aria-valuenow', Math.min(used, 100));
  $('spent').textContent = money(spent) + ' spent';
  $('used').textContent = used + '% used';

  $('daily').textContent = money(burn.requiredDailyAverage) + ' / day';
  $('days-left').textContent = 'For the next ' + daysLeft + (daysLeft === 1 ? ' day' : ' days') + ', including today.';
  $('burn').textContent = 'Burn rate ' + money(burn.dailyAverage) + '/day · Projected total ' + money(burn.projectedTotal);

  if (alertCount > 0) {
    $('notice').textContent = alertCount + (alertCount === 1 ? ' new notice' : ' new notices') + ' to review';
    $('notice').hidden = false;
  } else {
    $('notice').hidden = true;
  }

  // top category this month (the API sorts biggest first) and the newest expense
  if (categories.length > 0 && expenses.length > 0) {
    const top = categories[0];
    $('lead').textContent = top.category + ' leads spending · ' + Math.round(top.percentage) + '%';
    $('latest').textContent = 'Latest · ' + (expenses[0].note || expenses[0].category);
    $('latest-amount').textContent = 'Rs. ' + money(expenses[0].amount);
    $('spend-card').hidden = false;
  } else {
    $('spend-card').hidden = true;
  }

  show('runway');
}

function showAlertsLink(count) {
  $('alerts-count').textContent = count;
  $('alerts-link').hidden = count === 0;
}

// "2026-11-17" from the server, read as a local date
function parseDay(text) {
  const [y, m, d] = text.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const pad = (n) => String(n).padStart(2, '0');

async function load() {
  show('loading');
  showAlertsLink(0);

  try {
    // the server's own date decides which month this is
    const [burn, alerts] = await Promise.all([api('/expenses/burn-rate'), api('/alerts/active')]);
    const today = parseDay(burn.today);
    const first = today.getFullYear() + '-' + pad(today.getMonth() + 1);
    const last = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();

    const [expenses, categories] = await Promise.all([
      api('/expenses?from=' + first + '-01&to=' + first + '-' + pad(last)),
      api('/expenses/summary/category?month=' + first),
    ]);
    const alertCount = alerts.alerts.length;
    showAlertsLink(alertCount);

    if (expenses.length === 0) {
      return showState({
        title: 'No expenses yet',
        heading: 'Your month starts here',
        text: 'Add your first expense to start tracking.',
        button: 'Add expense',
        href: 'add-expense.html',
      });
    }
    if (!burn.budgetSet) {
      return showState({
        title: 'Set your budget',
        heading: 'Set your monthly budget',
        text: 'Add a budget to see how long your money lasts this month.',
        button: 'Set budget',
        href: 'budget.html',
      });
    }

    const budget = Number(burn.monthlyBudget);
    const spent = Number(burn.spentSoFar);
    if (spent >= budget) {
      return showState({
        title: 'Budget exceeded',
        heading: 'Your budget is used up',
        text: money(spent) + ' spent of ' + money(budget) + '. Daily allowance: 0',
        button: 'Review spending',
        href: 'analysis.html',
      });
    }
    if (burn.overBudget) {
      return showState({
        title: 'Watch your pace',
        heading: 'Spending too fast',
        text: 'Projected: ' + money(burn.projectedTotal) + ' against a ' + money(budget) + ' budget. Slow your daily spending.',
        button: 'Review budget',
        href: 'budget.html',
      });
    }
    showRunway(burn, today, alertCount, expenses, categories);
  } catch (err) {
    // a 401 is already on its way to the login page
    if (err && err.status === 401) return;
    // api() errors carry a status; anything else is a bug in this page
    const fromApi = err && typeof err.status === 'number';
    showState({
      title: "Couldn't load",
      heading: "Couldn't load your runway",
      text: fromApi ? err.message : 'Something went wrong. Please try again.',
      button: 'Retry',
    });
  }
}

load();

$('logout').addEventListener('click', () => {
  clearSession();
  location.replace('auth.html');
});
