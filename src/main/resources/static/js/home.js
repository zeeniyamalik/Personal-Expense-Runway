// home screen: picks one of the states from the burn-rate numbers

const $ = (id) => document.getElementById(id);

// computed figures (per day, projected) are rounded
const money = (n) => Math.round(Number(n)).toLocaleString('en-US');

// budget, spent and expense amounts keep their decimals, so 26500.5 is "26,500.50"
const moneyExact = (n) => {
  const x = Math.round(Number(n) * 100) / 100;
  return Number.isInteger(x)
    ? x.toLocaleString('en-US')
    : x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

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
  $('subline').textContent = '';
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
  $('remaining').textContent = moneyExact(budget - spent);
  $('of-budget').textContent = 'Remaining of ' + moneyExact(budget);
  const used = Math.floor((spent / budget) * 100);
  $('bar-fill').style.width = Math.min(used, 100) + '%';
  $('bar').setAttribute('aria-valuenow', Math.min(used, 100));
  $('spent').textContent = moneyExact(spent) + ' spent';
  $('used').textContent = used + '% used';

  $('daily').textContent = money(burn.requiredDailyAverage) + ' / day';
  $('days-left').textContent = 'For the next ' + daysLeft + (daysLeft === 1 ? ' day' : ' days') + ', including today.';
  $('burn').hidden = false;
  // the first days of a month say little about the pace, so the projection waits a week (same as the server)
  const projection = today.getDate() >= 7 ? ' · Projected total ' + money(burn.projectedTotal) : '';
  $('burn').textContent = 'Burn rate ' + money(burn.dailyAverage) + '/day' + projection;

  fillExpenseCards(alertCount, expenses, categories);
  for (const id of ['card-left', 'card-daily', 'add-card']) $(id).hidden = false;
  $('budget-card').hidden = true;
  $('exceeded').hidden = true;
  show('runway');
}

// spending is at or over the budget: the red card replaces the runway cards, the rest of Home stays
function showExceeded(burn, today, alertCount, expenses, categories) {
  const budget = Number(burn.monthlyBudget);
  const spent = Number(burn.spentSoFar);

  $('title').textContent = 'Your runway';
  $('subline').textContent = MONTH_NAMES[today.getMonth()] + ' ' + today.getFullYear();
  $('exceeded-label').textContent = spent > budget ? 'Budget exceeded' : 'Budget reached';
  $('exceeded-text').textContent = moneyExact(spent) + ' spent of ' + moneyExact(budget) + '. Daily allowance: 0';

  fillExpenseCards(alertCount, expenses, categories);
  $('exceeded').hidden = false;
  $('add-card').hidden = false;
  for (const id of ['card-left', 'card-daily', 'budget-card']) $(id).hidden = true;
  show('runway');
}

// the notice and spending cards, shared by the runway and the no-budget home
function fillExpenseCards(alertCount, expenses, categories) {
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
    const next = categories[1];
    $('second').hidden = !next;
    if (next) $('second').textContent = next.category + ' follows · ' + Math.round(next.percentage) + '%';
    $('latest').textContent = 'Latest · ' + (expenses[0].note || expenses[0].category);
    $('latest-amount').textContent = 'Rs. ' + moneyExact(expenses[0].amount);
    $('spend-card').hidden = false;
  } else {
    $('spend-card').hidden = true;
  }
}

// no budget: the budget card leads, then a daily limit placeholder, then expenses
function showNoBudget(today, alertCount, expenses, categories) {
  $('title').textContent = 'Your month';
  $('subline').textContent = MONTH_NAMES[today.getMonth()] + ' ' + today.getFullYear();

  fillExpenseCards(alertCount, expenses, categories);
  // the limit needs a budget, so a line stands in for the number
  $('daily').textContent = 'Your limit shows here';
  $('days-left').textContent = 'Add a budget and it works out what you can spend each day.';
  $('burn').hidden = true;
  $('card-left').hidden = true;
  $('card-daily').hidden = false;
  $('budget-card').hidden = false;
  $('add-card').hidden = false;
  $('exceeded').hidden = true;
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

    if (!burn.budgetSet) return showNoBudget(today, alertCount, expenses, categories);

    const budget = Number(burn.monthlyBudget);
    const spent = Number(burn.spentSoFar);
    if (spent >= budget) return showExceeded(burn, today, alertCount, expenses, categories);
    if (burn.overBudget) {
      return showState({
        title: 'Watch your pace',
        heading: 'Spending too fast',
        text: 'Projected: ' + money(burn.projectedTotal) + ' against a ' + moneyExact(budget) + ' budget. Slow your daily spending.',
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

// back from another page can restore this one from the cache; reload for a fresh alert count
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

load();
