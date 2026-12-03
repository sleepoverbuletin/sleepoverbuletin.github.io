// ---------- store ----------
const LS = 'sb-app-v1';
const SUPA_URL = 'https://suxizprlkpelmifmtprm.supabase.co';
const SUPA_KEY = 'sb_publishable_CiXincFl5lte-LZiNtlrcw_EsW9Xfdo';
const seed = {
  account: { handle: 'admin', email: 'admin@sleepover.app', pass: '••••••••' },
  passes: { admin: '1234' },
  friends: ['archie', 'nazar', 'harry'],
  events: [],
  draft: null,
};
let db;
try { db = JSON.parse(localStorage.getItem(LS)) || structuredClone(seed); }
catch { db = structuredClone(seed); }
if (!db.events) db = structuredClone(seed);
if (!db.passes) db.passes = {};

// per-device identity + unlock — never synced
const LS_ME = 'sb-me';
const LS_UNLOCK = 'sb-unlocked';
db.me = localStorage.getItem(LS_ME) || null;
let unlockedFor = localStorage.getItem(LS_UNLOCK) || null;
const passFor = h => db.passes[h] || '1234';

// supabase sync: single-row kv table `app_state` (id text pk, data jsonb)
const supaOn = () => SUPA_URL && SUPA_KEY;
const supaHeaders = { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, 'Content-Type': 'application/json' };
async function pull() {
  if (!supaOn()) return;
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/app_state?id=eq.app&select=data`, { headers: supaHeaders });
    const rows = await r.json();
    if (rows[0]?.data?.events) {
      db = rows[0].data;
      db.me = localStorage.getItem(LS_ME) || null;
      if (!db.passes) db.passes = {};
      localStorage.setItem(LS, JSON.stringify(db)); render();
    }
  } catch { /* offline — keep local copy */ }
}
const save = () => {
  localStorage.setItem(LS, JSON.stringify(db));
  if (supaOn()) {
    const shared = { ...db }; delete shared.me;
    fetch(`${SUPA_URL}/rest/v1/app_state`, {
      method: 'POST',
      headers: { ...supaHeaders, Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({ id: 'app', data: shared }),
    }).catch(() => {});
  }
};

// ---------- helpers ----------
const $app = document.getElementById('app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const stLabel = s => s === 'going' ? 'GOING' : s === 'maybe' ? 'MAYBE' : 'NOT GOING';
const stCls = s => s === 'going' ? 'st-going' : s === 'maybe' ? 'st-maybe' : 'st-no';
const stNext = s => s === 'going' ? 'maybe' : s === 'maybe' ? 'no' : 'going';
const goingCount = ev => ev.guests.filter(g => g.status === 'going').length;
const myGuest = ev => ev.guests.find(g => g.handle === db.me);
const isHost = ev => ev.host === db.me;

let backStack = [];
const nav = h => { backStack.push(location.hash); location.hash = h; };
const goBack = () => { const h = backStack.pop(); location.hash = h || '#/'; };

// exact ticket face replica from Figma node 10:610 (group-normalized coords, texts rotated ~86.4deg)
function ticketFace(ev) {
  return `
    <div class="tk-stub"></div>
    <div class="tk-v tk-cyan tk-sfd">See Full Details</div>
    <div class="tk-v tk-reg"  style="--cx:71.5px;--cy:47.2px">${esc(ev.place)}</div>
    <div class="tk-v tk-b16" style="--cx:100px;--cy:44.6px">${esc(ev.time)}</div>
    <div class="tk-v tk-med" style="--cx:173.8px;--cy:40.6px">${esc(ev.date)}</div>
    <img class="tk-plane" src="assets/plane.png" alt="">
    <div class="tk-v tk-name">${esc(ev.name)}</div>
    <img class="tk-curve" src="assets/route-line.svg" alt="">
    <div class="tk-v tk-reg"  style="--cx:86.3px;--cy:281.2px">${esc(ev.place2)}</div>
    <div class="tk-v tk-b16" style="--cx:114.9px;--cy:279.4px">${esc(ev.time2)}</div>
    <div class="tk-v tk-med" style="--cx:188.6px;--cy:272.6px">${esc(ev.date2)}</div>
    <div class="tk-hole h1"></div><div class="tk-hole h2"></div>
    <img class="tk-bar" src="assets/barcode.png" alt="">`;
}

function bottombar(back = true) {
  return `<div class="bottombar">
    ${back ? '<button class="btn" id="btn-back">Back</button>' : ''}
    <a class="btn" href="#/">Home</a>
  </div>`;
}
function bindBack() { const b = document.getElementById('btn-back'); if (b) b.onclick = goBack; }

// ---------- ticket renderers ----------
function miniTicket(ev, i, n, editing) {
  const r = (i - (n - 1) / 2) * Math.min(22, 60 / Math.max(n - 1, 1));
  return `
  <a class="mini-ticket tk" ${editing ? '' : `href="#/ticket/${ev.id}"`} data-title="${esc(ev.name)}"
     style="--r:${r}deg;--i:${i};--n:${n}">
    ${editing ? `<button class="mt-x" data-del="${ev.id}">×</button>` : ''}
    ${ticketFace(ev)}
  </a>`;
}
function fan(evs, editing = false) {
  const n = evs.length;
  return `<div class="fan ${editing ? 'editing' : ''}">${evs.map((e, i) => miniTicket(e, i, n, editing)).join('')}</div>`;
}
function bigTicket(ev, showStub = true) {
  return `<div class="big-wrap"><div class="tk big-ticket ${showStub ? '' : 'no-stub'}">${ticketFace(ev)}</div></div>`;
}

// ---------- screens ----------
function viewLock() {
  $app.innerHTML = `
    <h1>Sleepover<br>Buletin</h1>
    <p class="center subtle">@${esc(db.me)} — <a href="#" id="lock-switch" style="color:var(--cyan)">switch user</a></p>
    <form id="lock-form">
      <input class="field" name="p" type="password" placeholder="your password" required>
      <button class="btn cyan" type="submit">Enter</button>
      <p class="center subtle" id="lock-err" style="display:none">wrong password</p>
    </form>`;
  document.getElementById('lock-form').onsubmit = e => {
    e.preventDefault();
    if (new FormData(e.target).get('p') === passFor(db.me)) {
      unlockedFor = db.me; localStorage.setItem(LS_UNLOCK, db.me); render();
    } else {
      document.getElementById('lock-err').style.display = 'block';
      e.target.reset();
    }
  };
  document.getElementById('lock-switch').onclick = e => {
    e.preventDefault();
    localStorage.removeItem(LS_ME); db.me = null; render();
  };
}

function viewWho() {
  const opts = [...new Set([db.account?.handle, ...(db.friends || [])].filter(Boolean))];
  $app.innerHTML = `
    <h1>Who are<br>you?</h1>
    <div class="menu">
      ${opts.map(h => `<button class="btn" data-who="${esc(h)}">@${esc(h)}</button>`).join('')}
    </div>
    <form id="who-form"><input class="field" name="h" placeholder="or type your name" required><button class="btn cyan" type="submit">That's me</button></form>`;
  const pick = h => {
    const me = h.replace(/^@/, '').trim().toLowerCase();
    if (!me) return;
    localStorage.setItem(LS_ME, me); db.me = me; render();
  };
  document.querySelectorAll('[data-who]').forEach(b => b.onclick = () => pick(b.dataset.who));
  document.getElementById('who-form').onsubmit = e => { e.preventDefault(); pick(new FormData(e.target).get('h')); };
}

function viewHome() {
  $app.innerHTML = `
    <h1>Home</h1>
    <div class="menu">
      <a class="btn" href="#/tickets">Sleepover<br>Tickets</a>
      <a class="btn" href="#/settings">Settings</a>
      <a class="btn" href="#/new">New<br>Sleepover</a>
      <a class="btn" href="#/friends">Friends</a>
    </div>`;
}

function viewTickets(editing) {
  const evs = db.events;
  $app.innerHTML = `
    <h1>${editing ? 'Edit Mode' : 'Your Sleepover<br>Tickets'}</h1>
    ${evs.length ? fan(evs, editing) : '<p class="empty">NO SLEEPOVERS YET</p>'}
    ${editing
      ? '<button class="btn cyan" id="stop-edit">Stop Editing</button><p class="edit-warn center">Warning: deleting tickets will opt you out of the sleepover!</p>'
      : '<button class="btn cyan" id="start-edit">Edit</button>'}
    ${bottombar(!editing)}`;
  bindBack();
  const se = document.getElementById('start-edit');
  if (se) se.onclick = () => nav('#/tickets/edit');
  const st = document.getElementById('stop-edit');
  if (st) st.onclick = () => { location.hash = '#/tickets'; };
  $app.querySelectorAll('[data-del]').forEach(b => b.onclick = e => {
    e.preventDefault();
    const ev = db.events.find(x => x.id === b.dataset.del);
    if (ev) { db.draft = { optout: ev.id }; nav('#/optout/' + ev.id); }
  });
}

function viewTicket(id) {
  const ev = db.events.find(e => e.id === id);
  if (!ev) return void (location.hash = '#/tickets');
  $app.innerHTML = `
    <h1>Your Sleepover<br>Tickets</h1>
    ${bigTicket(ev, false)}
    <a class="btn" href="#/details/${ev.id}">See Full Details</a>
    ${bottombar()}`;
  bindBack();
}

function viewDetails(id) {
  const ev = db.events.find(e => e.id === id);
  if (!ev) return void (location.hash = '#/tickets');
  const me = myGuest(ev);
  const rows = ev.guests.map(g => `
    <div class="row">
      <span>${g.host ? '<span class="host-tag">HOST</span> ' : ''}${esc(g.handle)}</span>
      <span class="${stCls(g.status)}">${stLabel(g.status)}</span>
    </div>`).join('');
  $app.innerHTML = `
    <h1>${esc(ev.name)}<br>details</h1>
    ${bigTicket(ev, false)}
    <div class="detail-card">
      <div class="row"><span>Host</span><span class="host-tag">${esc(ev.host)}</span></div>
      ${rows}
    </div>
    <a class="btn ghost" href="#/resources/${ev.id}">Resources</a>
    ${me ? `<button class="btn" id="rsvp">Change RSVP — currently ${stLabel(me.status)}</button>` : ''}
    <button class="btn danger" id="optout">${isHost(ev) ? 'Delete Sleepover' : 'Opt Out'}</button>
    ${bottombar()}`;
  bindBack();
  const r = document.getElementById('rsvp');
  if (r) r.onclick = () => { me.status = stNext(me.status); save(); render(); };
  document.getElementById('optout').onclick = () => nav('#/optout/' + ev.id);
}

function viewOptout(id) {
  const ev = db.events.find(e => e.id === id);
  if (!ev) return void (location.hash = '#/tickets');
  const host = isHost(ev);
  $app.innerHTML = `
    <h1>${host ? 'Delete?' : 'Opt Out?'}</h1>
    <p style="font-size:30px;font-weight:600;margin-bottom:30px">Would you like to ${host ? 'delete' : 'opt out of'}<br>${esc(ev.name)}?</p>
    <button class="btn cyan" id="yes">Yes</button>
    <button class="btn" id="no">Back</button>`;
  document.getElementById('yes').onclick = () => {
    if (host) db.events = db.events.filter(e => e.id !== id);
    else ev.guests = ev.guests.filter(g => g.handle !== db.me);
    save(); location.hash = '#/tickets';
  };
  document.getElementById('no').onclick = goBack;
}

function viewNew() {
  if (!db.draft || db.draft.optout) db.draft = { guests: [], resources: [] };
  save();
  $app.innerHTML = `
    <h1>New</h1>
    <form id="nf">
      <input class="field" name="name" placeholder="Enter Name" required value="${esc(db.draft.name || '')}">
      <input class="field" name="date" placeholder="Enter Date 1 (e.g. Dec 11)" required value="${esc(db.draft.date || '')}">
      <input class="field" name="date2" placeholder="Enter Date 2 (e.g. Dec 12)" value="${esc(db.draft.date2 || '')}">
      <input class="field" name="place" placeholder="Enter Place 1" required value="${esc(db.draft.place || '')}">
      <input class="field" name="place2" placeholder="Enter Place 2" value="${esc(db.draft.place2 || '')}">
      <input class="field" name="time" placeholder="Enter Time 1 (e.g. 7PM)" value="${esc(db.draft.time || '')}">
      <input class="field" name="time2" placeholder="Enter Time 2 (e.g. 11AM)" value="${esc(db.draft.time2 || '')}">
      <button class="btn ghost" type="button" id="addres">Add Resources</button>
      <button class="btn ghost" type="button" id="invite">Invite Friends</button>
      <button class="btn cyan" type="submit">Done</button>
    </form>
    ${bottombar()}`;
  bindBack();
  const collect = () => Object.fromEntries(new FormData(document.getElementById('nf')));
  document.getElementById('addres').onclick = () => { db.draft = {...db.draft, ...collect()}; save(); nav('#/new/resources'); };
  document.getElementById('invite').onclick = () => { db.draft = {...db.draft, ...collect()}; save(); nav('#/new/invite'); };
  document.getElementById('nf').onsubmit = e => {
    e.preventDefault();
    const f = collect();
    const ev = {
      id: 'ev' + Date.now(), name: f.name.toUpperCase(),
      date: f.date, date2: f.date2 || f.date,
      time: f.time || 'TBD', time2: f.time2 || 'TBD',
      place: f.place, place2: f.place2 || f.place,
      host: db.me,
      guests: [{ handle: db.me, status: 'going', host: true },
        ...(db.draft.guests || []).map(h => ({ handle: h, status: 'maybe' }))],
      resources: db.draft.resources || [],
    };
    db.events.push(ev); db.draft = null; save();
    location.hash = '#/created/' + ev.id;
  };
}

function viewNewResources() {
  const d = db.draft || {};
  $app.innerHTML = `
    <h1>Resources</h1>
    <form id="rf">
      <input class="field" name="name" placeholder="Enter Resource Name" required>
      <input class="field" name="url" placeholder="Enter URL (leave blank if none)">
      <input type="file" class="field" id="rfile">
      <button class="btn cyan">Create</button>
    </form>
    ${(d.resources || []).map(r => `
      <div class="res-row"><span class="r-name">${esc(r.name)}</span>
      ${r.file ? `<a href="${r.file}" download="${esc(r.fname || r.name)}">Download</a>` : ''}
      ${r.url ? `<a href="${esc(r.url)}" target="_blank">Visit ↗</a>` : ''}</div>`).join('')}
    ${bottombar()}`;
  bindBack();
  document.getElementById('rf').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const file = document.getElementById('rfile').files[0];
    const push = dataUrl => {
      db.draft.resources.push({ name: f.get('name'), url: f.get('url'), file: dataUrl || null, fname: file?.name || null });
      save(); render();
    };
    if (file) {
      if (file.size > 1.5e6) return alert('File too large (1.5MB max)');
      const rd = new FileReader();
      rd.onload = () => push(rd.result);
      rd.readAsDataURL(file);
    } else push(null);
  };
}

function viewNewInvite() {
  const d = db.draft || { guests: [] };
  const invited = d.guests || [];
  $app.innerHTML = `
    <h1>Invite Friends</h1>
    ${db.friends.map(f => `
      <div class="frow"><div class="f-avatar"></div>
        <span class="f-name">@${esc(f)}</span>
        <button class="btn btn-sm ${invited.includes(f) ? 'cyan' : ''}" data-inv="${esc(f)}">${invited.includes(f) ? 'Added' : 'Add'}</button>
      </div>`).join('')}
    <a class="btn cyan" href="#/new">Invite Friends →</a>
    ${bottombar()}`;
  bindBack();
  $app.querySelectorAll('[data-inv]').forEach(b => b.onclick = () => {
    const f = b.dataset.inv;
    db.draft.guests = invited.includes(f) ? invited.filter(x => x !== f) : [...invited, f];
    save(); render();
  });
}

function viewResources(id) {
  const ev = db.events.find(e => e.id === id);
  if (!ev) return void (location.hash = '#/tickets');
  $app.innerHTML = `
    <h1>Resources</h1>
    ${ev.resources.length ? ev.resources.map(r => `
      <div class="res-row"><span class="r-name">${esc(r.name)}</span>
      ${r.file ? `<a href="${r.file}" download="${esc(r.fname || r.name)}">Download</a>` : ''}
      ${r.url ? `<a href="${esc(r.url)}" target="_blank">Visit ↗</a>` : ''}
      ${!r.file && !r.url ? '<span class="subtle">—</span>' : ''}</div>`).join('')
      : '<p class="empty">NO RESOURCES</p>'}
    ${bottombar()}`;
  bindBack();
}

function viewCreated(id) {
  const ev = db.events.find(e => e.id === id);
  $app.innerHTML = `
    <h1>Created</h1>
    <p style="font-size:34px;font-weight:600;line-height:1.3">Created ${ev ? esc(ev.name) : 'sleepover'}<br>successfully. View it in<br>Sleepover Tickets</p>
    <div style="margin:16px 0 40px"></div>
    <a class="btn" href="#/tickets">Sleepover Tickets</a>
    ${bottombar(false)}`;
}

function viewSettings() {
  $app.innerHTML = `
    <h1>Settings</h1>
    <div class="menu"><a class="btn" href="#/account">Account</a></div>
    <button class="btn" id="ch-pass">Change my password</button>
    <button class="btn" id="switch-user">Not you? (@${esc(db.me)}) Switch</button>
    ${bottombar()}`;
  bindBack();
  document.getElementById('ch-pass').onclick = () => {
    const v = prompt(`New password for @${db.me}:`);
    if (v && v.trim()) { db.passes[db.me] = v.trim(); save(); alert('Password updated'); }
  };
  document.getElementById('switch-user').onclick = () => {
    localStorage.removeItem(LS_ME); localStorage.removeItem(LS_UNLOCK);
    db.me = null; unlockedFor = null; render();
  };
}

function viewAccount() {
  const a = db.account;
  $app.innerHTML = `
    <h1>Account</h1>
    <div class="acct-avatar" id="av"></div>
    <p class="center subtle" style="margin-bottom:20px">Select a local image</p>
    <input type="file" id="avfile" accept="image/*" class="field">
    ${['handle','email','pass'].map(k => `
      <div class="acct-row"><button class="btn btn-sm" data-edit="${k}">Edit</button>
      <span class="val">${k === 'handle' ? '@' + esc(a.handle) : k === 'email' ? esc(a.email) : esc(a.pass)}</span></div>`).join('')}
    ${bottombar()}`;
  bindBack();
  $app.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
    const k = b.dataset.edit;
    const v = prompt(`New ${k}:`, a[k]);
    if (v) { a[k] = k === 'pass' ? '•'.repeat(v.length) : v; save(); render(); }
  });
  document.getElementById('avfile').onchange = e => {
    const f = e.target.files[0];
    if (f) document.getElementById('av').style.background = `url(${URL.createObjectURL(f)}) center/cover`;
  };
}

function viewFriends() {
  $app.innerHTML = `
    <h1>Friends</h1>
    ${db.friends.map(f => `
      <div class="frow"><div class="f-avatar"></div><span class="f-name">@${esc(f)}</span></div>`).join('')}
    <form id="af" class="btn-row">
      <input class="field" name="h" placeholder="@handle" required style="margin-bottom:0">
      <button class="btn cyan" style="width:auto">Add</button>
    </form>
    ${bottombar()}`;
  bindBack();
  document.getElementById('af').onsubmit = e => {
    e.preventDefault();
    const h = new FormData(e.target).get('h').replace('@','').trim().toLowerCase();
    if (h && !db.friends.includes(h)) { db.friends.push(h); save(); render(); }
  };
}

// ---------- router ----------
function render() {
  if (!db.me) return viewWho();
  if (unlockedFor !== db.me) return viewLock();
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const r = parts[0], arg = parts[1];
  if (r === 'tickets' && arg === 'edit') viewTickets(true);
  else if (r === 'tickets') viewTickets(false);
  else if (r === 'ticket') viewTicket(arg);
  else if (r === 'details') viewDetails(arg);
  else if (r === 'optout') viewOptout(arg);
  else if (r === 'new' && arg === 'resources') viewNewResources();
  else if (r === 'new' && arg === 'invite') viewNewInvite();
  else if (r === 'new') viewNew();
  else if (r === 'resources') viewResources(arg);
  else if (r === 'created') viewCreated(arg);
  else if (r === 'settings') viewSettings();
  else if (r === 'account') viewAccount();
  else if (r === 'friends') viewFriends();
  else viewHome();
}
window.addEventListener('hashchange', render);
render();
pull();
