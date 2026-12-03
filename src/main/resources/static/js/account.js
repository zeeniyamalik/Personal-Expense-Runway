// account: details, edit profile, change password, log out, delete account

const $ = (id) => document.getElementById(id);

const CARDS = ['details-card', 'edit-card', 'password-card', 'confirm-card', 'delete-card'];
const SUBS = {
  'details-card': 'Your details.',
  'edit-card': 'Change your name or username.',
  'password-card': 'Choose a new password.',
  'confirm-card': 'Your details.',
  'delete-card': 'Your details.',
};
let busy = false;
let toastTimers = [];

function showCard(id, focusId) {
  for (const input of document.querySelectorAll('.pw .input')) {
    input.type = 'password';
    input.nextElementSibling.setAttribute('aria-pressed', 'false');
    input.nextElementSibling.setAttribute('aria-label', 'Show password');
  }
  if (id !== 'details-card') { toastTimers.forEach(clearTimeout); $('toast').hidden = true; } // a leftover toast would cover the new card
  for (const card of CARDS) $(card).hidden = card !== id;
  $('sub').textContent = SUBS[id];
  window.scrollTo(0, 0);
  if (focusId) $(focusId).focus();
}

function toast(text) {
  toastTimers.forEach(clearTimeout);
  $('toast').textContent = text;
  $('toast').classList.remove('is-leaving');
  $('toast').hidden = false;
  toastTimers = [
    setTimeout(() => $('toast').classList.add('is-leaving'), 2500),
    setTimeout(() => { $('toast').hidden = true; }, 3000),
  ];
}

function setError(id, message) {
  $(id).textContent = message || '';
  $(id).hidden = !message;
}

// the first field message the server sent, or its general message
function serverMessage(err) {
  if (err && typeof err.status === 'number') {
    const first = Object.values(err.fieldErrors || {})[0];
    return first || err.message;
  }
  return 'Something went wrong. Please try again.';
}

function fill(user) {
  $('name').textContent = user.name || '—';
  $('username').textContent = user.username || '—';
  $('email').textContent = user.email || '—';
}

// show what was saved at login right away, then the fresh answer
fill(getUser() || {});

let edited = false; // true once the user saves a change, so a late first answer can't undo it

api('/users/me')
  .then((user) => {
    if (edited) return;
    fill(user);
    saveUser(user);
  })
  .catch((err) => {
    if (err && err.status === 401) return;
    $('load-error').textContent = (err && err.message) || 'Something went wrong. Please try again.';
    $('load-error').hidden = false;
  });

function saveUser(user) {
  try { localStorage.setItem(USER_KEY, JSON.stringify(user)); } catch { /* not saved */ }
}

// runs a save, keeps the button from being pressed twice
async function submit(button, errorId, work) {
  if (busy) return;
  busy = true;
  button.disabled = true;
  setError(errorId, '');
  try {
    await work();
  } catch (err) {
    if (err && err.status === 401) return;
    setError(errorId, serverMessage(err));
  } finally {
    busy = false;
    button.disabled = false;
  }
}

// ---------- show / hide password ----------
const EYE = '<svg class="eye" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>'
  + '<svg class="eye-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

for (const input of document.querySelectorAll('input[type="password"]')) {
  const box = document.createElement('div');
  box.className = 'pw';
  input.replaceWith(box);
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'pw__toggle';
  toggle.setAttribute('aria-label', 'Show password');
  toggle.setAttribute('aria-pressed', 'false');
  toggle.innerHTML = EYE;
  const setVisible = (show) => {
    input.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(show));
    toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  };
  toggle.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the box
  toggle.addEventListener('click', () => setVisible(input.type === 'password'));
  // clicking or tabbing anywhere else hides it again
  box.addEventListener('focusout', (e) => { if (!box.contains(e.relatedTarget)) setVisible(false); });
  box.append(input, toggle);
}

// ---------- edit profile ----------
$('open-edit').addEventListener('click', () => {
  const user = getUser() || {};
  $('edit-name').value = user.name || '';
  $('edit-username').value = user.username || '';
  setError('edit-error', '');
  showCard('edit-card', 'edit-name');
});
$('edit-cancel').addEventListener('click', () => showCard('details-card', 'open-edit'));

$('edit-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('edit-name').value.trim();
  const username = $('edit-username').value.trim();
  if (!name) return setError('edit-error', 'Enter your name.');
  if (!/^[a-zA-Z0-9_.]{4,20}$/.test(username)) {
    return setError('edit-error', 'Username must be 4 to 20 characters: letters, numbers, _ and .');
  }
  submit($('edit-save'), 'edit-error', async () => {
    const user = await api('/users/me', { method: 'PUT', body: { name, username } });
    edited = true;
    fill(user);
    saveUser(user);
    showCard('details-card', 'open-edit');
    toast('Profile updated.');
  });
});

// ---------- change password ----------
$('open-password').addEventListener('click', () => {
  $('password-form').reset();
  setError('password-error', '');
  showCard('password-card', 'current-password');
});
$('password-cancel').addEventListener('click', () => {
  $('password-form').reset();
  showCard('details-card', 'open-password');
});

$('password-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const currentPassword = $('current-password').value;
  const newPassword = $('new-password').value;
  if (!currentPassword) return setError('password-error', 'Enter your current password.');
  if (!/^(?=.*\d)(?=.*[^a-zA-Z0-9]).{8,}$/.test(newPassword)) {
    return setError('password-error', 'New password needs at least 8 characters, with a number and a special character.');
  }
  if (newPassword !== $('repeat-password').value) return setError('password-error', "The new passwords don't match.");
  submit($('password-save'), 'password-error', async () => {
    await api('/users/me/password', { method: 'PUT', body: { currentPassword, newPassword } });
    $('password-form').reset();
    showCard('details-card', 'open-password');
    toast('Password changed.');
  });
});

// ---------- log out ----------
$('logout').addEventListener('click', () => showCard('confirm-card', 'confirm-logout'));
$('cancel-logout').addEventListener('click', () => showCard('details-card', 'logout'));
$('confirm-logout').addEventListener('click', () => {
  clearSession();
  location.replace('auth.html');
});

// ---------- delete account ----------
$('open-delete').addEventListener('click', () => {
  $('delete-form').reset();
  setError('delete-error', '');
  showCard('delete-card', 'delete-password');
});
$('delete-cancel').addEventListener('click', () => {
  $('delete-form').reset();
  showCard('details-card', 'open-delete');
});

$('delete-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const password = $('delete-password').value;
  if (!password) return setError('delete-error', 'Enter your password to delete your account.');
  submit($('delete-confirm'), 'delete-error', async () => {
    await api('/users/me', { method: 'DELETE', body: { password } });
    clearSession();
    location.replace('auth.html');
  });
});
