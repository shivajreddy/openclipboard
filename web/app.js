const $ = id => document.getElementById(id);
const paths = {
  pause:'M8 5v14M16 5v14', play:'M6 4l13 8-13 8z', power:'M12 2v10M5 5a10 10 0 1 0 14 0',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.01',
  arrow:'M4 12h16m-7-7 7 7-7 7', plus:'M12 5v14M5 12h14', x:'M6 6l12 12M18 6 6 18',
  clip:'M20 11 11 20a6 6 0 0 1-8-9l8-8a4.3 4.3 0 0 1 6 6l-8 8a2 2 0 0 1-3-3l8-8',
  pin:'M14 3l7 7-4 1-4 4v5l-9-9h5l4-4zM9 15l-6 6',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7',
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
  if (!$('dialog').open) $('dialog').showModal();
}
$('close').onclick = () => $('dialog').close();
function confirmAction(title, text, label, action, danger = false) {
  modal(title, [el('p', text)], [
    button('Cancel', () => $('dialog').close(), null, 'line'),
    button(label, async () => { await action(); $('dialog').close(); }, null, danger ? 'primary danger' : 'primary')
  ]);
}

const encoder = new TextEncoder(), decoder = new TextDecoder();
const MAX = 16 * 1024 * 1024;
let state, events, pinnedOnly = false, pending = Promise.resolve();
const link = new URLSearchParams(location.hash.slice(1));
const failed = {provider:'Your sign-in provider did not answer as expected. The server’s log says why.',
  denied:'Your sign-in provider did not let you in.', expired:'That sign-in took too long. Try again.'}[link.get('error')];
const usable = () => state && !state.paused && !busy && !$('dialog').open;
function call(op, fields = {}, data = new Uint8Array()) {
  // One at a time, so a late answer cannot undo a more recent action.
  const next = pending.then(async () => {
    if (data.length > MAX) throw Error('Choose a file under 16 MiB.');
    const response = await fetch('/api', {
      method:'POST', body:new Blob([JSON.stringify({op, ...fields}) + '\n', data]),
      signal:AbortSignal.timeout(120000), redirect:'error'
    });
    if (response.status === 401) signedOut();
    if (!response.ok) {
      const messages = {401:'Sign in to continue.', 403:'Open OpenClipboard at the address your server was set up with.',
        404:'This item is no longer available.', 413:'Item exceeds 16 MiB.'};
      throw Object.assign(Error(messages[response.status] || `Transfer failed (${response.status}).`), {status:response.status});
    }
    if (op === 'get') return new Uint8Array(await response.arrayBuffer());
    const result = await response.json();
    if (result.error) throw Error(result.error);
    return result;
  });
  pending = next.catch(() => {});
  return next;
}
function gate(title, message, signIn) {
  $('app').hidden = $('controls').hidden = true;
  $('gate').hidden = false;
  $('gateTitle').textContent = title;
  $('gateText').textContent = message;
  $('signIn').hidden = !signIn;
}
function signedOut() {
  gate(state ? 'You were signed out' : 'One clipboard for all your devices', failed || 'Sign in to open it on this device.', true);
  events?.close();
  state = events = undefined;
  $('dialog').close();
  $('history').replaceChildren();
  $('devices').replaceChildren();
  $('draft').value = $('query').value = rich = '';
  files = [];
  compose();
}
$('signIn').onclick = () => location.assign('/login');
async function refresh() {
  try {
    const data = await call('list', {id:state?.version || 0});
    if (!data.same) {
      state = data;
      devices();
      render();
      updateSend();
    }
    $('gate').hidden = true;
    $('controls').hidden = $('app').hidden = false;
    status(state.paused ? 'Paused' : 'Sharing on', state.paused ? 'Sharing is paused on every device. Resume to send new items.' : '');
    if (!events) listen();
    if (sessionStorage.getItem('approve')) approve();
  } catch (error) {
    if (error.status === 401) return;
    if (!state) gate('Reconnecting…', error.status === 403 ? error.message : 'Check that the OpenClipboard server is running.');
    status('Offline', 'The server is not answering. Reconnecting…');
    if (!events) setTimeout(refresh, 3000);
  }
}
function listen() {
  events?.close();
  events = new EventSource('/events');
  events.onopen = events.onmessage = refresh;
  events.onerror = () => {
    // The browser reconnects by itself, except after an error page from a proxy.
    if (events?.readyState === EventSource.CLOSED) setTimeout(() => { if (events) listen(); }, 3000);
    refresh();
  };
}
function status(label, notice) {
  if ($('status').textContent === label && $('notice').textContent === notice) return;
  $('status').textContent = label;
  $('status').classList.toggle('live', !notice);
  $('notice').textContent = notice;
  $('notice').hidden = !notice;
  $('composer').inert = !!notice;
}
// Phones cut the connection of a page in the background without telling it.
document.addEventListener('visibilitychange', () => { if (!document.hidden && events) listen(); });
window.addEventListener('online', () => { if (events) listen(); });
async function change(op, fields) {
  await call(op, fields);
  await refresh();
}

const when = new Intl.DateTimeFormat(undefined, {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'});
function devices() {
  $('deviceCount').textContent = state.devices.length;
  $('welcome').hidden = state.devices.length > 1;
  $('addMore').hidden = !$('welcome').hidden;
  $('devices').replaceChildren(...state.devices.map(d => {
    const row = el('div', undefined, 'device');
    const glyph = el('div', undefined, 'deviceIcon');
    glyph.append(icon(d.kind === 'key' || /iPhone|iPad|Android/.test(d.name) ? 'phone' : 'desktop'));
    const info = el('div', undefined, 'deviceInfo');
    info.append(el('strong', d.name), el('small', d.id === state.me ? 'This browser' : d.online ? 'Connected'
      : 'Last seen ' + when.format(d.seen), d.id === state.me || d.online ? 'live' : ''));
    row.append(glyph, info, button('Manage ' + d.name, () => manage(d), 'edit'));
    return row;
  }));
  $('pause').replaceChildren(icon(state.paused ? 'play' : 'pause'), state.paused ? 'Resume' : 'Pause');
}
function field(label, value) {
  const node = el('label', label), input = el('input');
  input.value = value;
  input.maxLength = 64;
  input.autocomplete = 'off';
  node.append(input);
  return [node, input];
}
function manage(d) {
  const [label, input] = field('Device name', d.name);
  const save = button('Save', async () => {
    await change('rename', {id:d.id, name:input.value.trim()});
    $('dialog').close();
  }, null, 'primary');
  input.onkeydown = e => { if (e.key === 'Enter') save.click(); };
  modal(d.name, [label], [button('Sign out', () => signOut(d), null, 'line'), save]);
}
function signOut(d) {
  confirmAction(d.id === state.me ? 'Sign out of this browser?' : `Sign out ${d.name}?`,
    'It will no longer be able to read or send items.', 'Sign out', () => change('remove', {id:d.id}), true);
}
$('leave').onclick = () => signOut(state.devices.find(d => d.id === state.me));
function approve() {
  const link = new URLSearchParams(sessionStorage.getItem('approve'));
  sessionStorage.removeItem('approve');
  const hash = link.get('connect'), name = link.get('name') || 'Computer';
  if (!/^[0-9a-f]{64}$/.test(hash)) return toast('This link is incomplete. Copy all of it from the terminal.');
  modal(`Connect ${name}?`, [
    el('p', 'Continue only if you just ran ocb connect on that computer and it shows this code:'),
    el('code', `${hash.slice(0, 4)}-${hash.slice(4, 8)}`, 'match'),
    el('p', 'Text copied there will reach all your devices, and text copied elsewhere will replace its clipboard.')
  ], [button('Cancel', () => $('dialog').close(), null, 'line'), button('Connect', async () => {
    await change('connect', {kind:'desktop', name, hash});
    $('dialog').close();
    toast(`${name} is connected`);
  }, null, 'primary')]);
}
function guide(text, page) {
  const node = el('a', text);
  node.href = `https://github.com/shivajreddy/openclipboard/blob/main/docs/${page}.md`;
  node.target = '_blank';
  node.rel = 'noopener';
  return node;
}
function value(label, text) {
  const node = el('div', undefined, 'value');
  node.append(el('span', label), el('code', text), button('Copy ' + label.toLowerCase(), () => copyText(text), 'copy'));
  return node;
}
for (const id of ['add', 'addMore', 'mobileAdd']) $(id).onclick = () => {
  const install = el('p');
  install.append(guide('Install OpenClipboard', 'computers'), ' there and run this command. Copy and paste then work as usual, on every device at once.');
  modal('Add a device', [
    el('h3', 'Phone or tablet'), el('p', `Open ${location.host} there and sign in. On an iPhone, choose Share, then Add to Home Screen.`),
    el('h3', 'Windows, Mac or Linux'), install, value('Command', `ocb connect ${location.origin}`),
    el('h3', 'iPhone shortcuts'), el('p', 'Receive new text without opening this page, and send with a tap on the back of the phone.')
  ], [button('Set up shortcuts', shortcuts, 'phone', 'line')]);
};
function shortcuts() {
  const [label, name] = field('Name', 'iPhone shortcuts');
  const announce = el('input'), option = el('label', 'Automatic paste', 'option');
  announce.type = 'checkbox';
  announce.setAttribute('role', 'switch');
  option.append(announce);
  modal('Set up iPhone shortcuts', [
    el('p', 'This makes a key that lets shortcuts read and send text.'), label, option,
    el('p', 'Text you copy elsewhere is then ready to paste on this iPhone. Needs iOS 27 and the free ntfy app, which only ever sees the words “New text”.')
  ], [button('Create key', async () => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const key = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(key)));
    const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    const {topic} = await call('connect', {kind:'key', name:name.value.trim(), hash, enabled:announce.checked});
    await refresh();
    const values = [value('Address', location.origin + '/text'), value('Authorization', 'Bearer ' + key)];
    if (topic) {
      const {origin, pathname} = new URL(topic);
      values.push(value('ntfy topic', pathname.slice(1)));
      if (origin !== 'https://ntfy.sh') values.push(value('ntfy server', origin));
    }
    modal('Add these to your shortcuts', [guide('Open the step-by-step guide', 'iphone'), ...values,
      el('p', 'The key is not shown again. To replace it, sign it out under Devices and create another.')]);
  }, null, 'primary')]);
}
$('pause').onclick = () => run(() => change('pause', {enabled:!state.paused}));
$('clear').onclick = () => confirmAction('Clear history?', 'Remove unpinned items for everyone. Pinned items will stay.', 'Clear history', () => change('clear'), true);
$('help').onclick = () => modal('Using OpenClipboard', [
  el('h3','Share'), el('p','Type or paste text, paste a screenshot, or attach files up to 16 MiB each. Press Ctrl/⌘ + Enter to send. Computers running ocb connect send every text you copy.'),
  el('h3','Paste'), el('p','Choose Copy, then paste into your app. Select an item to preview or save it.'),
  el('h3','Find'), el('p','Press / to search previews, file names or devices. Pin items to keep them when history fills up (64 items or 64 MiB).'),
  el('h3','Privacy'), el('p','Everyone who can sign in to this server shares this clipboard. History stays in the server’s memory and is erased when it restarts. Pause before copying anything private.')
]);
const formats = {text:'Text', rich:'Rich text', code:'Code', link:'Link', color:'Color', image:'Image', file:'File', rtf:'RTF'};
const isText = c => c.kind === 'text' || c.kind === 'rich';
const kindOf = c => c.kind === 'text' ? textKind(c.preview) : c.kind;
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
  $('send').disabled = busy || !state || (!files.length && !$('draft').value);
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
  if (!usable()) return;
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
  if (!usable()) return;
  rich = $('draft').value ? '' : html;
  $('draft').value += text;
  $('draft').focus();
  compose();
}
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
document.addEventListener('paste', e => {
  if (!usable() || e.target === $('query')) return;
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
    if (usable()) $('drop').hidden = false;
  }
});
document.addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').hidden = true; });
document.addEventListener('drop', e => {
  e.preventDefault();
  $('drop').hidden = true;
  attach(e.dataTransfer.files);
});
document.addEventListener('keydown', e => {
  if (!state || $('dialog').open || e.isComposing) return;
  if (e.key === '/' && !['INPUT','TEXTAREA'].includes(e.target.tagName)) {
    e.preventDefault(); $('query').focus();
  } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault(); $('send').click();
  }
});
if (/Mac|iPhone|iPad/.test(navigator.platform)) $('shortcut').textContent = '⌘ ↵';
$('composer').onsubmit = async e => {
  e.preventDefault();
  if (!usable()) return;
  busy = true;
  compose();
  $('send').textContent = 'Sending…';
  try {
    const text = $('draft').value;
    const data = encoder.encode(rich ? text + '\0' + rich : text);
    const keep = files.concat(state.items.filter(c => c.pinned));
    if (text) keep.push({size:data.length});
    if (keep.length > 64 || keep.reduce((sum, c) => sum + c.size, 0) > 64 * 1024 * 1024) {
      throw Error('This batch won’t fit with the pinned items. Send less or unpin an item.');
    }
    if (text) {
      await call('add', {kind:rich ? 'rich' : 'text'}, data);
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
    await refresh();
    if (state) render();
  }
};

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { throw Error('Select the text, then choose Copy.'); }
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
  // Safari only allows a copy that starts before the item has loaded.
  const data = bytes ? Promise.resolve(bytes) : call('get', {id:c.id});
  const part = (type, pick) => data.then(async d => new Blob([await pick(content(c, d))], {type}));
  const parts = isText(c) ? {'text/plain':part('text/plain', d => d.text)} : {'image/png':part('image/png', d => png(d.blob))};
  if (c.kind === 'rich') parts['text/html'] = part('text/html', d => d.html);
  try {
    await navigator.clipboard.write([new ClipboardItem(parts)]);
    toast('Copied');
  } catch {
    const loaded = await data;
    if (!$('dialog').open) await details(c, loaded);
    toast(isText(c) ? 'Select the text, then choose Copy.' : 'Hold the image to copy it, or save it.');
  }
}
async function details(c, bytes) {
  bytes ??= await call('get', {id:c.id});
  const {text, blob} = content(c, bytes);
  const nodes = [el('p', `${formats[kindOf(c)]} · ${size(c.size)} · ${c.from_name}`)];
  const actions = [button('Save', () => save(c, bytes), 'download', 'line')];
  let url;
  if (isText(c)) nodes.push(el('pre', text));
  else if (raster(c)) {
    const image = el('img');
    image.alt = c.name;
    image.src = url = URL.createObjectURL(blob);
    nodes.push(image);
  }
  if (isText(c) || raster(c)) actions.push(button('Copy', () => copy(c, bytes), 'copy', 'primary'));
  modal(c.name || formats[kindOf(c)], nodes, actions, () => { if (url) URL.revokeObjectURL(url); });
}
function render() {
  const query = $('query').value.trim().toLowerCase();
  const list = state.items.filter(c => (!pinnedOnly || c.pinned) &&
    `${c.preview} ${c.from_name} ${formats[kindOf(c)]}`.toLowerCase().includes(query)).reverse();
  $('count').textContent = state.items.length;
  $('all').setAttribute('aria-pressed', !pinnedOnly);
  $('pinned').setAttribute('aria-pressed', pinnedOnly);
  $('clear').disabled = !state.items.some(c => !c.pinned);
  $('empty').hidden = !!list.length;
  $('emptyTitle').textContent = query ? 'No matches' : pinnedOnly ? 'No pinned items' : 'Nothing shared yet';
  $('emptyText').textContent = query ? 'Try another search.' : pinnedOnly ? 'Use the pin on an item to keep it here.' : 'Send text, images or files to start your history.';
  $('history').replaceChildren();
  for (const c of list) {
    const type = kindOf(c);
    const card = el('article', undefined, 'row clip card ' + type);
    const kind = el('div', undefined, 'kind');
    kind.append(icon(type === 'rich' ? 'text' : type));
    if (type === 'color') kind.style.backgroundColor = c.preview;
    const body = el('div', undefined, 'details');
    const preview = el('button', c.preview || formats[type], 'preview');
    preview.onclick = () => run(() => details(c));
    const meta = `${formats[type]} · ${c.source === state.me ? 'You' : c.from_name} · ${time.format(c.created)} · ${size(c.size)}`;
    body.append(preview, el('small', meta, 'meta'));
    const actions = el('div', undefined, 'actions');
    const pin = button(c.pinned ? 'Unpin' : 'Pin', () => change('pin', {id:c.id, enabled:!c.pinned}), 'pin');
    pin.setAttribute('aria-pressed', c.pinned);
    actions.append(isText(c) || raster(c) ? button('Copy', () => copy(c), 'copy', 'line') :
      button('Save', async () => save(c, await call('get', {id:c.id})), 'download', 'line'), pin, button('Delete', () => confirmAction('Delete item?',
      'This removes it from every device’s history.', 'Delete', () => change('delete', {id:c.id}), true), 'trash', 'icon danger'));
    card.append(kind, body, actions);
    $('history').append(card);
  }
}
$('all').onclick = () => { pinnedOnly = false; render(); };
$('pinned').onclick = () => { pinnedOnly = true; render(); };
$('query').oninput = render;
history.replaceState(null, '', '/');
window.onhashchange = () => location.reload();
// Signing in leaves this page, so an approval link waits here until then.
if (link.has('connect')) sessionStorage.setItem('approve', link);
refresh();
