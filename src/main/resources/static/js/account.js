// account: your details and log out

const $ = (id) => document.getElementById(id);

function fill(user) {
  $('name').textContent = user.name || '—';
  $('username').textContent = user.username || '—';
  $('email').textContent = user.email || '—';
}

// show what was saved at login right away, then the fresh answer
fill(getUser() || {});

api('/users/me')
  .then(fill)
  .catch((err) => {
    if (err && err.status === 401) return;
    $('load-error').textContent = (err && err.message) || 'Something went wrong. Please try again.';
    $('load-error').hidden = false;
  });

function askToLogOut(ask) {
  $('details-card').hidden = ask;
  $('confirm-card').hidden = !ask;
  window.scrollTo(0, 0);
  (ask ? $('confirm-logout') : $('logout')).focus();
}

$('logout').addEventListener('click', () => askToLogOut(true));
$('cancel-logout').addEventListener('click', () => askToLogOut(false));
$('confirm-logout').addEventListener('click', () => {
  clearSession();
  location.replace('auth.html');
});
