// analysis: where a month's money went, the last months, links to forecast and insights

let month = thisMonth();
let months = null; // months that have spending, newest first
let requestId = 0;
let picked = false; // true once the user chooses a month

const rs = (n) => 'Rs. ' + money(n);
const shortMonth = (key) => MONTH_NAMES[Number(key.slice(5)) - 1].slice(0, 3);

function renderCategories(list) {
  $('categories').replaceChildren(...list.map((item) => {
    const row = el('div', 'cat');
    const head = el('div', 'cat__row');
    head.append(el('span', '', item.category), el('span', '', rs(item.total) + ' · ' + Math.round(item.percentage) + '%'));
    const bar = el('div', 'bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = el('div', 'bar__fill');
    fill.style.width = Math.min(Math.max(item.percentage, 0), 100) + '%';
    bar.append(fill);
    row.append(head, bar);
    return row;
  }));
}

// the three calendar months ending at the chosen one, oldest first
function lastThreeKeys(key) {
  let year = Number(key.slice(0, 4));
  let m = Number(key.slice(5));
  const keys = [];
  for (let i = 0; i < 3; i++) {
    keys.unshift(year + '-' + pad(m));
    if (--m === 0) { m = 12; year--; }
  }
  return keys;
}

// the last three months up to the chosen one, oldest first
function renderMonths() {
  const first = [...months].sort()[0];
  const shown = lastThreeKeys(month).filter((key) => key >= first);
  $('months').replaceChildren(...shown.map((key) => {
    const total = monthTotals.get(key) || 0; // a month with no spending shows Rs. 0
    return el('span', '', shortMonth(key) + ' ' + rs(total));
  }));
  const inProgress = month === thisMonth();
  $('progress').hidden = !inProgress;
  $('progress').textContent = MONTH_NAMES[Number(month.slice(5)) - 1] + ' is still in progress.';
}

let monthTotals = new Map();

async function load() {
  const mine = ++requestId;
  $('month-label').textContent = monthName(month);
  show('loading');
  try {
    // months are kept even if the category call fails, so the picker still works
    const monthlyReq = api('/expenses/summary/monthly').then((monthly) => {
      monthTotals = new Map(monthly.map((s) => [String(s.month), Number(s.total)]));
      months = [...monthTotals.keys()].sort().reverse();
    });
    const [categories] = await Promise.all([api('/expenses/summary/category?month=' + month), monthlyReq]);
    if (mine !== requestId) return; // a newer month is already loading

    // a new month has no spending yet, so start from the latest month that has some
    if (!picked && month === thisMonth() && !monthTotals.has(month) && months.length > 0) {
      month = months[0];
      return load();
    }

    if (months.length === 0) {
      return showState({
        heading: 'No spending to analyse yet',
        text: 'Add an expense to see where your money goes.',
        button: 'Add expense',
        href: 'add-expense.html',
      });
    }
    if (categories.length === 0) {
      return showState({
        heading: 'No spending in ' + monthName(month),
        text: 'Pick another month, or add an expense.',
        button: 'Add expense',
        href: 'add-expense.html',
      });
    }
    renderCategories(categories);
    renderMonths();
    show('content');
  } catch (err) {
    if (mine !== requestId) return;
    if (err && err.status === 401) return; // already heading to the login page
    const fromApi = err && typeof err.status === 'number';
    showState({
      heading: "Couldn't load your analysis",
      text: fromApi ? err.message : 'Something went wrong. Please try again.',
      button: 'Retry',
      onClick: load,
    });
  }
}

$('month-pill').addEventListener('click', () => {
  const keys = [...new Set([thisMonth(), month, ...(months || [])])].sort().reverse();
  openSheet('Month', keys.map((key) => ({ label: monthName(key), value: key })), month, (value) => {
    picked = true;
    month = value;
    load();
  });
});
$('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) $('sheet').close(); });

load();
