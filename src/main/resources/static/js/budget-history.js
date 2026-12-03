// budget history: one card per past month, from GET /budgets/history

const $ = (id) => document.getElementById(id);

// whole amounts have no decimals, so 26500.50 is not shown as 26,501
const money = (n) => {
  const x = Number(n);
  return Number.isInteger(x)
    ? x.toLocaleString('en-US')
    : x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

function show(block) {
  for (const id of ['loading', 'state', 'list']) $(id).hidden = id !== block;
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

// a small helper so each card is built with textContent, never innerHTML
function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function monthCard(item) {
  // the server sends the month as "2026-10"
  const [year, month] = String(item.month).split('-').map(Number);
  const card = document.createElement('section');
  card.className = 'card month-card';
  card.append(
    el('h2', 'month-card__name', MONTH_NAMES[month - 1] + ' ' + year),
    el('span', 'month-card__budget', 'Budget Rs. ' + money(item.budget)),
    el('span', 'month-card__spent', 'Spent Rs. ' + money(item.spent)),
    el('span', 'month-card__result' + (item.overspent ? ' is-over' : ''), item.message),
  );
  return card;
}

async function load() {
  show('loading');

  try {
    const history = await api('/budgets/history');

    if (history.length === 0) {
      return showState({
        heading: 'No past budgets yet',
        text: 'Finished months show up here once you have set a budget for them.',
        button: 'Back to budget',
        href: 'budget.html',
      });
    }

    $('list').replaceChildren(...history.map(monthCard));
    show('list');
  } catch (err) {
    // a 401 is already on its way to the login page
    if (err && err.status === 401) return;
    const fromApi = err && typeof err.status === 'number';
    showState({
      heading: "Couldn't load your history",
      text: fromApi ? err.message : 'Something went wrong. Please try again.',
      button: 'Retry',
    });
  }
}

load();
