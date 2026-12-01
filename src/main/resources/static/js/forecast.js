// forecast: the flat 3-month average for each category, shown for the next three months

function cell(text, className) {
  const node = el('span', className, text);
  node.setAttribute('role', className.includes('head') ? 'columnheader' : 'cell');
  return node;
}

async function load() {
  show('loading');
  try {
    const data = await api('/expenses/forecast');
    if (data.forecasts.length === 0) {
      return showState({
        heading: 'Not enough history yet',
        text: 'Forecast needs ' + data.monthsNeeded + ' full months of history. You have ' + data.completedMonths + ' of ' + data.monthsNeeded + ' so far.',
        button: 'Back to analysis',
        href: 'analysis.html',
      });
    }
    const keys = data.forecasts[0].months.map((m) => String(m.month));
    const cells = [cell('Category', 'table__head'), ...keys.map((k) => cell(MONTH_NAMES[Number(k.slice(5)) - 1].slice(0, 3), 'table__head num'))];
    for (const item of data.forecasts) {
      cells.push(cell(item.category, 'table__cat'));
      for (const m of item.months) cells.push(cell(money(Math.round(Number(m.forecast))), 'num'));
    }
    $('table').replaceChildren(...cells);
    show('content');
  } catch (err) {
    if (err && err.status === 401) return;
    const fromApi = err && typeof err.status === 'number';
    showState({
      heading: "Couldn't load your forecast",
      text: fromApi ? err.message : 'Something went wrong. Please try again.',
      button: 'Retry',
      onClick: load,
    });
  }
}

load();
