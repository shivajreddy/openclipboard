import { gcm, qr } from './vendor.js';

const $ = id => document.getElementById(id);
const paths = {
  pause:'M8 5v14M16 5v14', play:'M6 4l13 8-13 8z', power:'M12 2v10M5 5a10 10 0 1 0 14 0',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.01',
  arrow:'M4 12h16m-7-7 7 7-7 7', plus:'M12 5v14M5 12h14', x:'M6 6l12 12M18 6 6 18',
  clip:'M20 11 11 20a6 6 0 0 1-8-9l8-8a4.3 4.3 0 0 1 6 6l-8 8a2 2 0 0 1-3-3l8-8',
  pin:'M14 3l7 7-4 1-4 4v5l-9-9h5l4-4zM9 15l-6 6',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7',
  qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4m0-3v1m-7 3v3m4 0h3',
  search:'M17 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15.5 15.5 21 21',
  desktop:'M3 4h18v13H3zM8 21h8m-4-4v4', phone:'M6 2h12v20H6zM11 18h2',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
  edit:'M14 6l4 4M3 21l5-1L21 7l-4-4L4 16z',
  paste:'M8 5H4v16h16V5h-4M8 3h8v5H8zM8 12h8m-8 4h5',
  copy:'M9 9h12v12H9zM15 6V3H3v12h3', download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  text:'M4 7V4h16v3m-8-3v16m-4 0h8', code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 3l-4 18',
  link:'M10 14l4-4M8 12l-3 3a4 4 0 0 0 6 6l4-4m1-5 3-3a4 4 0 0 0-6-6L9 7',
  file:'M5 2h9l5 5v15H5zM14 2v6h5M9 13h6m-6 4h4',
  image:'M3 3h18v18H3zM3 17l5-5 4 4 4-5 5 6M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0'
};
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function icon(name) {
  const node = el('i');
  node.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name] || paths.file}"/></svg>`;
  return node;
}
document.querySelectorAll('[data-icon]').forEach(node => node.replaceWith(icon(node.dataset.icon)));
function button(label, click, glyph, cls = 'icon') {
  const node = el('button', '', cls);
  node.title = label;
  node.setAttribute('aria-label', label);
  if (glyph) node.append(icon(glyph));
  if (!cls.includes('icon')) node.append(el('span', label));
  node.onclick = () => run(click);
  return node;
}
let toastTimer;
function toast(message) {
  const box = $('toast');
  ($('dialog').open ? $('dialog') : document.body).append(box);
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.hidden = true, 3200);
}
async function run(fn) {
  try { await fn(); } catch (e) { toast(e.message); }
}
function modal(title, content, actions = [], cleanup) {
  $('title').textContent = title;
  $('content').replaceChildren(...content);
  $('actions').replaceChildren(...actions);
  $('dialog').onclose = () => {
    $('content').replaceChildren();
    $('actions').replaceChildren();
    cleanup?.();
  };
  $('dialog').showModal();
}
$('close').onclick = () => $('dialog').close();
function confirmAction(title, text, label, action, danger = false) {
  modal(title, [el('p', text)], [
    button('Cancel', () => $('dialog').close(), null, 'line'),
    button(label, async () => { await action(); $('dialog').close(); }, null, danger ? 'primary danger' : 'primary')
  ]);
}

const encoder = new TextEncoder(), decoder = new TextDecoder();
const requestAAD = encoder.encode('openclipboard/1');
const MAX = 16 * 1024 * 1024;
const validToken = /^\d{1,12}\.[A-Za-z0-9_-]{22}$/;
const privateLink = /\/#\d+\.[\w-]{22}/;
let me, key, webKey, seq = 0, generation = 0, state, active = false, refreshing = false, lastFull = 0;
let pending = Promise.resolve(), timer, pairedId, pinnedOnly = false;
function credentials(token) {
  const [id, bytes] = token.split('.');
  me = Number(id);
  generation = 0;
  key = Uint8Array.from(atob(bytes.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  webKey = crypto.subtle?.importKey('raw', key, 'AES-GCM', false, ['encrypt','decrypt']);
  document.body.classList.toggle('guest', me !== 0);
}
async function crypt(op, iv, additionalData, bytes) {
  // LAN HTTP pages lack Web Crypto; localhost can use the browser's native AES.
  if (!webKey) return gcm(key, iv, additionalData)[op](bytes);
  const algorithm = {name:'AES-GCM',iv,additionalData};
  return new Uint8Array(await crypto.subtle[op](algorithm, await webKey, bytes));
}
function call(op, fields = {}, data = new Uint8Array()) {
  // Serialize writes and reads so late packets cannot undo a more recent action.
  const next = pending.then(async () => {
    if (!key) throw Error('Pair this device again.');
    if (data.length > MAX) throw Error('Choose a file under 16 MiB.');
    seq = Math.max(seq + 1, Date.now() * 1000);
    const header = encoder.encode(JSON.stringify({ op, seq, generation, ...fields }) + '\n');
    const packet = new Uint8Array(header.length + data.length);
    packet.set(header); packet.set(data, header.length);
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await crypt('encrypt', nonce, requestAAD, packet);
    const response = await fetch('/sync', {
      method:'POST', headers:{'X-OpenClipboard-Device': String(me)}, body:new Blob([nonce, sealed]),
      signal:AbortSignal.timeout(30000), redirect:'error'
    });
    if (!response.ok) {
      if (response.status === 412) {
        $('dialog').close();
        gate('Clipboard changed', 'Another tab joined or left a clipboard. Reload this tab to continue.');
        throw Error('Clipboard changed. Reload this tab.');
      }
      const messages = {401:'This link or session has expired.', 404:'This item is no longer available.',
        410:'This desktop has been disconnected.', 502:'Cannot reach the other computer.',
        409:'Please try again.', 413:'Item exceeds 16 MiB.', 423:'Sharing is paused.'};
      throw Object.assign(Error(messages[response.status] || `Transfer failed (${response.status}).`), {status:response.status});
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const plain = await crypt('decrypt', bytes.subarray(0,12), nonce, bytes.subarray(12));
    if (op === 'get') return plain;
    const result = JSON.parse(decoder.decode(plain));
    if (result.error) throw Error(result.error);
    return result;
  });
  pending = next.catch(() => {});
  return next;
}
function gate(title, message, form) {
  active = false;
  clearTimeout(timer);
  $('app').hidden = $('controls').hidden = true;
  $('gate').hidden = false;
  $('gateTitle').textContent = title;
  $('gateText').textContent = message;
  $('join').hidden = form !== 'join';
  $('enter').hidden = form !== 'enter';
  $('backLocal').hidden = true;
}
function forget(title, message, form) {
  sessionStorage.removeItem('openclipboard');
  key = webKey = state = undefined;
  $('dialog').close();
  $('history').replaceChildren();
  $('devices').replaceChildren();
  $('draft').value = '';
  $('query').value = '';
  pinnedOnly = false;
  files = []; rich = '';
  compose();
  gate(title, message, form);
}
function connect(token) {
  sessionStorage.setItem('openclipboard', token);
  credentials(token);
  active = true;
  refresh(true);
}
function begin(token) {
  if (!validToken.test(token)) return gate('Pair this device', 'On the host, choose Pair a device. Scan the QR code or enter the code below.', 'enter');
  if (token.startsWith('0.')) return connect(token);
  credentials(token);
  $('deviceName').value = /Android/.test(navigator.userAgent) ? 'Android' :
    /iPhone|iPad|Windows|Mac|Linux/.exec(navigator.userAgent)?.[0] || 'My device';
  gate('Join this clipboard', 'Everyone paired can read shared items. Join only on a trusted network. Your system clipboard stays private until you paste here.', 'join');
}
$('enter').onsubmit = e => {
  e.preventDefault();
  const code = $('code').value.trim().split('#').pop();
  if (!validToken.test(code)) return toast('Check the pairing code and try again.');
  $('code').value = '';
  begin(code);
};
$('join').onsubmit = async e => {
  e.preventDefault();
  const submit = $('join').querySelector('button');
  submit.disabled = true;
  try {
    const {token} = await call('join', {name:$('deviceName').value.trim()});
    connect(token);
  } catch (err) {
    if (err.status === 401) gate('Invite expired', 'Ask the host for a fresh invitation.', 'enter');
    else toast(err.message);
  } finally { submit.disabled = false; }
};
async function refresh(full = false) {
  if (!active || refreshing) return;
  clearTimeout(timer);
  refreshing = true;
  try {
    const data = await call('list', {id:full || Date.now() - lastFull > 14000 ? 0 : state?.version || 0});
    if (!active) return;
    $('gate').hidden = true;
    $('backLocal').hidden = true;
    $('controls').hidden = $('app').hidden = false;
    if (!data.same) {
      lastFull = Date.now();
      const changed = data.version !== state?.version || data.peer !== state?.peer;
      generation = data.generation;
      state = data;
      devices();
      if (changed) render();
      if (pairedId && data.devices.some(d => d.id === pairedId)) {
        pairedId = null;
        $('dialog').close();
        toast('Device paired');
      }
    }
    status(state.paused ? 'Paused' : 'Sharing on', state.paused ? 'Sharing is paused. Resume to send and receive items.' : '');
  } catch (err) {
    if (!active) return;
    if (err.status === 401) return forget('Session ended', 'Start OpenClipboard again or use a new invitation from the host.', 'enter');
    if ([410,423,502].includes(err.status)) {
      if (state) $('dialog').close();
      state = undefined;
      $('history').replaceChildren();
      $('gate').hidden = false;
      $('gateTitle').textContent = err.status === 423 ? 'Sharing paused' : err.message;
      $('gateText').textContent = err.status === 410 ? 'Return to your local clipboard to pair again.' : 'Waiting for the host to resume…';
      $('backLocal').hidden = me !== 0;
      $('join').hidden = $('enter').hidden = $('app').hidden = true;
    } else if (!state) {
      $('gateTitle').textContent = 'Reconnecting…';
      $('gateText').textContent = 'Check that OpenClipboard is running and both devices are on the same network.';
    }
    status('Offline', 'Host is offline. Reconnecting…');
  } finally {
    refreshing = false;
    if (active) timer = setTimeout(refresh, document.hidden ? 6000 : state ? 750 : 2000);
  }
}
function status(label, notice) {
  if ($('status').textContent === label && $('notice').textContent === notice) return;
  $('status').textContent = label;
  $('status').classList.toggle('live', !notice);
  $('notice').textContent = notice;
  $('notice').hidden = !notice;
  $('composer').inert = !!notice;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(true); });
window.addEventListener('online', () => refresh(true));
async function change(op, fields) {
  await call(op, fields);
  await refresh(true);
}

function devices() {
  const self = state.peer || me;
  document.body.classList.toggle('peer', !!state.peer);
  $('link').hidden = state.devices.length > 1 || state.paused;
  $('unlink').hidden = !state.peer;
  $('deviceCount').textContent = state.devices.length;
  $('welcome').hidden = state.devices.length > 1;
  $('pairMore').hidden = !$('welcome').hidden;
  $('devices').replaceChildren();
  for (const d of state.devices) {
    const row = el('div', undefined, 'device');
    const glyph = el('div', undefined, 'deviceIcon');
    glyph.append(icon(d.id && /phone|ipad|android|tablet/i.test(d.name) ? 'phone' : 'desktop'));
    const info = el('div', undefined, 'deviceInfo');
    const online = d.id === 0 || d.id === self || Date.now() - d.seen < 25000;
    const role = d.id === self ? 'This device' : !d.id ? 'Host' : online ? 'Connected' : 'Away';
    info.append(el('strong', d.name), el('small', role, online ? 'live' : ''));
    row.append(glyph, info);
    if (d.id === self) row.append(button('Rename device', () => rename(d.name), 'edit'));
    else if (!self) row.append(button('Disconnect ' + d.name, () => confirmAction('Disconnect device?',
      `${d.name} will need a new invite to read or send items.`, 'Disconnect', () => change('remove', {id:d.id}), true), 'x', 'icon danger'));
    $('devices').append(row);
  }
  $('pause').replaceChildren(icon(state.paused ? 'play' : 'pause'), state.paused ? 'Resume' : 'Pause');
  for (const id of ['pair','pairMore','mobilePair']) $(id).disabled = state.paused;
  $('autoSend').checked = state.send;
  $('autoCopy').checked = state.receive;
  $('warning').hidden = !state.warning;
  $('warning').textContent = state.warning;
  $('stop').title = me ? 'Leave clipboard' : 'Stop OpenClipboard';
  $('stop').setAttribute('aria-label', $('stop').title);
}
function rename(name) {
  const input = el('input');
  input.value = name;
  input.maxLength = 32;
  input.setAttribute('aria-label', 'Device name');
  const save = button('Save', async () => {
    await change('rename', {name:input.value.trim()});
    $('dialog').close();
  }, null, 'primary');
  input.onkeydown = e => { if (e.key === 'Enter') save.click(); };
  modal('Rename device', [input], [save]);
  input.select();
}
async function pair() {
  if (!state.addresses.length) {
    modal('Connect to Wi-Fi', [el('p', 'No private network address found. Connect to Wi-Fi, then restart OpenClipboard without --local. You can also use a private VPN.')]);
    return;
  }
  const {invite} = await call('invite');
  pairedId = Number(invite.split('.')[0]);
  const address = el('select');
  address.setAttribute('aria-label','Network address');
  state.addresses.forEach(a => address.add(new Option(a, a)));
  // Prefer LAN over a VPN address when several network interfaces are up.
  address.value = state.addresses.find(a => !a.startsWith('100.')) || state.addresses[0];
  const image = el('img', undefined, 'qr');
  image.alt = 'Scan to join this clipboard';
  const link = el('code');
  address.onchange = () => {
    link.textContent = `http://${address.value}/#${invite}`;
    const code = qr(0,'M');
    code.addData(link.textContent); code.make();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(code.createSvgTag(6, 24));
  };
  address.onchange();
  const expiry = setTimeout(() => { $('dialog').close(); toast('Invite expired'); }, 300000);
  modal('Pair a device', [
    el('p','On the same trusted Wi-Fi, scan this code or open the link. It works once for 5 minutes.'),
    image, ...(state.addresses.length > 1 ? [address] : []), link,
    el('p','Keep this window open until the other device joins. It will be able to read your history.')
  ], [button('Copy invite link', () => copyText(link.textContent), 'copy', 'primary')], () => {
    clearTimeout(expiry);
    if (pairedId && active) run(() => call('cancel', {name:invite}));
    pairedId = null;
  });
}
for (const id of ['pair','pairMore','mobilePair']) $(id).onclick = () => run(pair);
$('link').onclick = () => {
  const input = el('input');
  input.placeholder = 'Paste an invite link';
  input.setAttribute('aria-label', input.placeholder);
  input.autocomplete = 'off';
  input.spellcheck = false;
  const join = button('Join clipboard', async () => {
    await call('connect', {name:input.value.trim()});
    location.reload();
  }, null, 'primary');
  input.onkeydown = e => { if (e.key === 'Enter') join.click(); };
  modal('Join another clipboard', [
    el('p','On the other computer, choose Pair a device and copy the invite link. Keep its pairing window open.'),
    input, el('p','Your local history stays on this computer. Automatic sharing will be off until you enable it.')
  ], [join]);
  input.focus();
};
$('backLocal').onclick = $('unlink').onclick = () => run(async () => {
  const result = await call('disconnect');
  if (!result.notified) sessionStorage.setItem('openclipboard.left', 'true');
  location.reload();
});
$('pause').onclick = () => run(() => change('pause', {enabled:!state.paused}));
$('stop').onclick = () => confirmAction(me ? 'Leave this clipboard?' : 'Stop OpenClipboard?',
  me ? 'You’ll need a new invite to reconnect.' : state?.peer ? 'This computer will disconnect. Your local session will be erased.' : 'All devices will disconnect. History and pins will be erased.',
  me ? 'Leave' : 'Stop OpenClipboard', async () => {
    await call(me ? 'leave' : 'stop');
    forget(me ? 'Disconnected' : 'OpenClipboard stopped', me ? 'Use a new invitation to reconnect.' : 'Run OpenClipboard again to start a new session.', me ? 'enter' : null);
  }, true);
$('clear').onclick = () => confirmAction('Clear history?', 'Remove unpinned items for everyone. Pinned items will stay.', 'Clear history', () => change('clear'), true);
for (const [id, op] of [['autoSend','send'], ['autoCopy','receive']]) {
  $(id).onchange = () => {
    const enabled = $(id).checked;
    $(id).checked = !enabled;
    if (!enabled) return run(() => change(op, {enabled}));
    confirmAction(op === 'send' ? 'Share new copies?' : 'Replace your clipboard?',
      op === 'send' ? 'New text copied on this computer will be shared with all paired devices, even when this tab is closed. This may include passwords or codes. Pause before copying anything private.'
        : 'Shared text will replace the clipboard on this computer, even when this tab is closed. Only enable this for devices you trust.',
      'Enable', () => change(op, {enabled}));
  };
}
$('help').onclick = () => modal('Using OpenClipboard', [
  el('h3','Share'), el('p','Pair devices on trusted Wi-Fi. Type or paste text, paste a screenshot, or attach files up to 16 MiB each. Press Ctrl/⌘ + Enter to send.'),
  el('h3','Paste'), el('p','Choose Copy, then paste into your app. Tap an item to preview or save it. Mobile browsers may require a long press to copy or save images.'),
  el('h3','Find'), el('p','Press / to search previews, file names or devices. Pin items to keep them when history fills up (64 items or 64 MiB).'),
  el('h3','Privacy'), el('p','The host holds history in memory until you stop OpenClipboard. Closing this tab leaves the host running. Use only trusted networks: the app loads over HTTP, and clipboard transfers use experimental Blood encryption. Avoid sensitive items.')
]);

const formats = {text:'Text', rich:'Rich text', code:'Code', link:'Link', color:'Color', image:'Image', file:'File', rtf:'RTF'};
const isText = c => ['text','rich','code','link','color'].includes(c.kind);
const raster = c => c.kind === 'image' && /^image\/(png|jpeg|webp|gif|avif)$/.test(c.mime);
const size = n => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.ceil(n/1024)} KiB` : `${(n/1048576).toFixed(1)} MiB`;
const time = new Intl.DateTimeFormat(undefined, {hour:'numeric', minute:'2-digit'});
function textKind(text) {
  if (/^https?:\/\/[^\s]+$/i.test(text)) return 'link';
  if (/^#([a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(text)) return 'color';
  if (/^(?:```|(?:const|let|var|function|import|class|def|fn|pub fn)\s)|\n\s+[{}]/m.test(text)) return 'code';
  return 'text';
}
let files = [], rich = '', busy = false;
function updateSend() {
  $('send').disabled = busy || !active || (!files.length && !$('draft').value);
}
function compose() {
  $('attachments').hidden = !rich && !files.length;
  $('attachments').replaceChildren();
  function chip(name, remove) {
    const node = el('div', undefined, 'chip');
    node.append(el('span', name), button('Remove ' + name, () => { remove(); compose(); }, 'x'));
    $('attachments').append(node);
  }
  if (rich) chip('Rich text', () => { rich = ''; });
  files.forEach((f, i) => chip(`${f.name} · ${size(f.size)}`, () => files.splice(i, 1)));
  updateSend();
  $('draft').readOnly = busy;
  $('attach').disabled = busy;
  $('paste').disabled = busy;
  $('attachments').inert = busy;
}
function attach(list) {
  if (busy || !active || !state || state.paused) return;
  for (const f of list) {
    if (f.size > MAX) toast(`${f.name} exceeds 16 MiB.`);
    else if (files.length >= 64) toast('Send up to 64 items at once.');
    else files.push(f);
  }
  compose();
}
$('attach').onclick = () => $('files').click();
$('files').onchange = e => { attach(e.target.files); e.target.value = ''; };
$('draft').oninput = () => {
  if (!rich) return updateSend();
  rich = '';
  compose();
};
function insert(text, html) {
  if (busy || !active || !state || state.paused) return;
  if (privateLink.test(text) || privateLink.test(html)) {
    return toast('Keep OpenClipboard links private. Use Join another clipboard for invitations.');
  }
  rich = $('draft').value ? '' : html;
  $('draft').value += text;
  $('draft').focus();
  compose();
}
if (navigator.clipboard?.read) {
  $('dragHint').hidden = true;
  $('paste').hidden = false;
  $('paste').onclick = () => run(async () => {
    let items;
    try { items = await navigator.clipboard.read(); }
    catch {
      $('draft').focus();
      return toast('Use your usual paste shortcut or long-press the text box.');
    }
    for (const item of items) {
      const read = async type => item.types.includes(type) ? (await item.getType(type)).text() : '';
      const text = await read('text/plain');
      if (text) insert(text, await read('text/html'));
      else if (item.types.includes('image/png')) {
        attach([new File([await item.getType('image/png')], 'Clipboard.png', {type:'image/png'})]);
      } else toast('Use Add files for this format.');
    }
  });
}
document.addEventListener('paste', e => {
  if (!active || !state || state.paused || busy || $('dialog').open || e.target === $('query')) return;
  const data = e.clipboardData;
  if (!data) return;
  const text = data.getData('text/plain');
  const html = data.getData('text/html');
  if (data.files.length && !text) {
    e.preventDefault();
    attach(data.files);
  } else if (text && (!$('draft').value || e.target !== $('draft'))) {
    e.preventDefault();
    insert(text, html);
  } else if (!text && data.getData('text/rtf')) {
    e.preventDefault();
    attach([new File([data.getData('text/rtf')], 'Clipboard.rtf', {type:'application/rtf'})]);
  }
});
document.addEventListener('dragover', e => {
  if (e.dataTransfer.types.includes('Files')) {
    e.preventDefault();
    if (active && !$('dialog').open && !state?.paused) $('drop').hidden = false;
  }
});
document.addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').hidden = true; });
document.addEventListener('drop', e => {
  e.preventDefault();
  $('drop').hidden = true;
  if (!$('dialog').open) attach(e.dataTransfer.files);
});
document.addEventListener('keydown', e => {
  if (!active || !state || $('dialog').open || e.isComposing) return;
  if (e.key === '/' && !['INPUT','TEXTAREA'].includes(e.target.tagName)) {
    e.preventDefault(); $('query').focus();
  } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault(); $('send').click();
  }
});
if (/Mac|iPhone|iPad/.test(navigator.platform)) $('shortcut').textContent = '⌘ ↵';
$('composer').onsubmit = async e => {
  e.preventDefault();
  if (busy || !active || !state || state.paused) return;
  busy = true;
  compose();
  $('send').textContent = 'Sending…';
  try {
    const text = $('draft').value;
    if (privateLink.test(text) || privateLink.test(rich)) throw Error('Keep OpenClipboard links private.');
    const data = encoder.encode(rich ? text + '\0' + rich : text);
    const keep = files.concat(state.items.filter(c => c.pinned));
    if (text) keep.push({size:data.length});
    if (keep.length > 64 || keep.reduce((sum, c) => sum + c.size, 0) > 64 * 1024 * 1024) {
      throw Error('This batch won’t fit with the pinned items. Send less or unpin an item.');
    }
    if (text) {
      await call('add', {kind:rich ? 'rich' : textKind(text)}, data);
      rich = $('draft').value = '';
    }
    while (files.length) {
      const f = files[0];
      const kind = /\.rtf$/i.test(f.name) ? 'rtf' : f.type.startsWith('image/') ? 'image' : 'file';
      await call('add', {kind, name:f.name, mime:f.type}, new Uint8Array(await f.arrayBuffer()));
      files.shift();
      compose();
    }
    pinnedOnly = false;
    $('query').value = '';
    toast('Sent to clipboard');
  } catch (err) { toast(err.message); }
  finally {
    busy = false;
    $('send').replaceChildren('Send', icon('arrow'));
    compose();
    await refresh(true);
    if (state) render();
  }
};

function legacyCopy(text, html) {
  const input = el('textarea');
  input.value = text;
  input.readOnly = true;
  ($('dialog').open ? $('dialog') : document.body).append(input);
  input.select();
  input.setSelectionRange(0, text.length);
  const richCopy = event => {
    event.clipboardData.setData('text/plain', text);
    event.clipboardData.setData('text/html', html);
    event.preventDefault();
  };
  if (html) input.addEventListener('copy', richCopy);
  try { return document.execCommand('copy'); } finally { input.remove(); }
}
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    if (!legacyCopy(text)) throw Error('Long-press the text, then choose Copy.');
  }
  toast('Copied');
}
function content(c, data) {
  if (!isText(c)) return {blob:new Blob([data], {type:raster(c) ? c.mime : 'application/octet-stream'})};
  const [text, html] = decoder.decode(data).split('\0');
  return {text, html};
}
function save(c, data) {
  const file = el('a');
  const bytes = c.kind === 'rich' ? content(c, data).html : data;
  const url = URL.createObjectURL(new Blob([bytes], {type:'application/octet-stream'}));
  file.href = url;
  file.download = c.name || (c.kind === 'rich' ? 'Clipboard.html' : 'Clipboard.txt');
  file.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function canCopy(c) {
  return isText(c) || (raster(c) && navigator.clipboard?.write && window.ClipboardItem);
}
async function png(blob) {
  if (blob.type === 'image/png') return blob;
  const bitmap = await createImageBitmap(blob);
  try {
    if (bitmap.width * bitmap.height > 24e6) throw Error('Image too large to copy.');
    const canvas = el('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    return await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  } finally { bitmap.close(); }
}
async function copy(c, bytes) {
  if (!navigator.clipboard && isText(c) && encoder.encode(c.preview).length === c.size && legacyCopy(c.preview)) return toast('Copied');
  const data = bytes ? Promise.resolve(bytes) : call('get', {id:c.id});
  const decoded = data.then(d => content(c,d));
  if (window.ClipboardItem && navigator.clipboard?.write) {
    const parts = {};
    const part = (type, field) => decoded.then(d => new Blob([d[field]], {type}));
    if (isText(c)) parts['text/plain'] = part('text/plain', 'text');
    if (c.kind === 'rich') parts['text/html'] = part('text/html', 'html');
    if (c.kind === 'image') parts['image/png'] = decoded.then(d => png(d.blob));
    try {
      await navigator.clipboard.write([new ClipboardItem(parts)]);
      return toast('Copied');
    } catch {
      if (!isText(c)) return toast('Open the image to save it.');
    }
  }
  const {text,html} = await decoded;
  if (html && legacyCopy(text,html)) return toast('Copied');
  try { await copyText(text); } catch {
    if (!$('dialog').open) await details(c, await data);
    toast('Select the text and choose Copy.');
  }
}
async function details(c, bytes) {
  bytes ??= await call('get', {id:c.id});
  const {text, blob} = content(c, bytes);
  const nodes = [el('p', `${formats[c.kind]} · ${size(c.size)} · ${c.from_name}`)];
  const actions = [button('Save', () => save(c, bytes), 'download', 'line')];
  let url;
  if (isText(c)) nodes.push(el('pre', text));
  else if (raster(c)) {
    const image = el('img');
    image.alt = c.name;
    image.src = url = URL.createObjectURL(blob);
    nodes.push(image);
  }
  if (canCopy(c)) actions.push(button('Copy', () => copy(c, bytes), 'copy', 'primary'));
  modal(c.name || formats[c.kind], nodes, actions, () => { if (url) URL.revokeObjectURL(url); });
}
function render() {
  const self = state.peer || me;
  const query = $('query').value.trim().toLowerCase();
  const list = state.items.filter(c => (!pinnedOnly || c.pinned) &&
    `${c.preview} ${c.from_name} ${formats[c.kind]}`.toLowerCase().includes(query)).reverse();
  $('count').textContent = state.items.length;
  $('all').setAttribute('aria-pressed', !pinnedOnly);
  $('pinned').setAttribute('aria-pressed', pinnedOnly);
  $('clear').disabled = !state.items.some(c => !c.pinned);
  $('empty').hidden = !!list.length;
  $('emptyTitle').textContent = query ? 'No matches' : pinnedOnly ? 'No pinned items' : 'Nothing shared yet';
  $('emptyText').textContent = query ? 'Try another search.' : pinnedOnly ? 'Use the pin on an item to keep it here.' : 'Send text, images or files to start your history.';
  $('history').replaceChildren();
  for (const c of list) {
    const card = el('article', undefined, 'row clip card ' + c.kind);
    const kind = el('div', undefined, 'kind');
    kind.append(icon(c.kind === 'rich' ? 'text' : c.kind));
    if (c.kind === 'color' && textKind(c.preview) === 'color') kind.style.backgroundColor = c.preview;
    const body = el('div', undefined, 'details');
    const preview = el('button', c.preview || formats[c.kind], 'preview');
    preview.onclick = () => run(() => details(c));
    const meta = `${formats[c.kind]} · ${c.source === self ? 'You' : c.from_name} · ${time.format(c.created)} · ${size(c.size)}`;
    body.append(preview, el('small', meta, 'meta'));
    const actions = el('div', undefined, 'actions');
    const pin = button(c.pinned ? 'Unpin' : 'Pin', () => change('pin', {id:c.id, enabled:!c.pinned}), 'pin');
    pin.setAttribute('aria-pressed', c.pinned);
    actions.append(canCopy(c) ? button('Copy', () => copy(c), 'copy', 'line') :
      button('Save', async () => save(c, await call('get', {id:c.id})), 'download', 'line'), pin);
    if (!self || c.source === self) actions.append(button('Delete', () => confirmAction('Delete item?',
      'This removes it from all paired devices.', 'Delete', () => change('delete', {id:c.id}), true), 'trash', 'icon danger'));
    card.append(kind, body, actions);
    $('history').append(card);
  }
}
$('all').onclick = () => { pinnedOnly = false; render(); };
$('pinned').onclick = () => { pinnedOnly = true; render(); };
$('query').oninput = render;
const fragment = location.hash.slice(1);
history.replaceState(null, '', '/');
const saved = sessionStorage.getItem('openclipboard');
if (!fragment && saved) connect(saved);
else begin(fragment);
if (sessionStorage.getItem('openclipboard.left')) {
  sessionStorage.removeItem('openclipboard.left');
  toast('Disconnected locally. The host may still list this device.');
}
