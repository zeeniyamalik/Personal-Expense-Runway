// AI insights: only generated when the user asks; one view is shown at a time

const VIEWS = {
  intro: { id: 'intro', title: 'AI insights', sub: 'A moment to reflect on your spending.' },
  finding: { id: 'finding', title: 'Finding insights', sub: '' },
  result: { id: 'result', title: 'Your insights', sub: 'Based on your latest spending.' },
  unavailable: { id: 'unavailable', title: 'Insights unavailable', sub: '' },
};
let busy = false;

function showView(name) {
  for (const key in VIEWS) $(VIEWS[key].id).hidden = key !== name;
  $('title').textContent = VIEWS[name].title;
  $('sub').textContent = VIEWS[name].sub;
  document.title = VIEWS[name].title + ' | Expense Runway';
  window.scrollTo(0, 0);
}

function renderResult(data) {
  $('summary').textContent = (data && data.summary) || '';
  const tips = (data && data.avoid) || [];
  $('tips-card').hidden = tips.length === 0;
  $('tips').replaceChildren(...tips.map((tip) => {
    const item = el('div', 'tip');
    item.append(el('h3', 'tip__head', tip.category + ' · ' + tip.priorityLabel), el('p', '', tip.reason));
    return item;
  }));
  // the refresh button sits in the last card that is showing
  const refresh = $('refresh-btn') || el('button', 'btn');
  refresh.id = 'refresh-btn';
  refresh.type = 'button';
  refresh.textContent = 'Refresh insights';
  refresh.onclick = getInsights;
  ($('tips-card').hidden ? $('summary-card') : $('tips-card')).append(refresh);
}

async function getInsights() {
  if (busy) return;
  busy = true;
  showView('finding');
  try {
    renderResult(await api('/ai/insights'));
    showView('result');
  } catch (err) {
    if (err && err.status === 401) return;
    // offline gets its own wording; any other failure is "try again later"
    $('unavailable-text').textContent = err && err.status === 0
      ? err.message
      : 'Insights are unavailable right now. Your saved expenses are still here.';
    showView('unavailable');
  } finally {
    busy = false;
  }
}

$('get-btn').addEventListener('click', getInsights);
