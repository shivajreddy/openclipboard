// Run after building. Only talks to loopback. The system clipboard is left alone
// unless OCB_TEST_CLIPBOARD is set, which overwrites it. CI does that on each platform.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { gcm } from '../web/vendor.js';

const program = process.argv[2] || (process.platform === 'win32' ? './ocb.exe' : './ocb');
const processes = [];
async function start(port) {
  const host = spawn(program, ['--no-open', '--local', `--port=${port}`], {stdio:['ignore','pipe','inherit']});
  processes.push(host);
  const done = once(host, 'exit');
  for await (const line of createInterface({input:host.stdout})) {
    if (!line.startsWith('Private dashboard: ')) continue;
    const url = new URL(line.slice(19));
    return {url, done, api:device(url, url.hash.slice(1))};
  }
  throw Error('Host did not start.');
}
const shutdown = () => processes.forEach(p => p.kill());
const timeout = setTimeout(shutdown, 60000);
function device(url, token) {
  const [id, secret] = token.split('.');
  const key = Buffer.from(secret, 'base64url');
  let seq = 0;
  return async (op, fields = {}, data = Buffer.alloc(0), status = 200) => {
    const header = JSON.stringify({op, seq:++seq, ...fields}) + '\n';
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = gcm(key, iv, Buffer.from('openclipboard/1')).encrypt(Buffer.concat([Buffer.from(header),data]));
    const result = await fetch(url.origin + '/sync', {
      method:'POST', headers:{'X-OpenClipboard-Device':id}, body:Buffer.concat([iv,sealed])
    });
    assert.equal(result.status, status, `${op} status ${result.status}`);
    if (status !== 200) return;
    const body = Buffer.from(await result.arrayBuffer());
    const plain = Buffer.from(gcm(key,body.subarray(0,12),iv).decrypt(body.subarray(12)));
    if (op === 'get') return plain;
    const value = JSON.parse(plain);
    assert(!value.error, `${op}: ${value.error}`);
    return value;
  };
}
function systemClipboard(text) {
  const copy = text !== undefined;
  const [command, ...args] = {
    win32:['pwsh', '-NoProfile', '-Command', copy ? 'Set-Clipboard $env:OCB_TEXT'
      : '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Clipboard -Raw'],
    darwin:[copy ? 'pbcopy' : 'pbpaste'],
    linux:process.env.WAYLAND_DISPLAY ? [copy ? 'wl-copy' : 'wl-paste']
      : ['xclip', '-selection', 'clipboard', copy ? '-in' : '-out']
  }[process.platform];
  // The Linux tools keep running to serve the copy, so waiting for their output would hang.
  const result = spawnSync(command, args, {input:text, encoding:'utf8', timeout:15000,
    stdio:['pipe', copy ? 'ignore' : 'pipe', 'ignore'], env:{...process.env, LC_ALL:'en_US.UTF-8', OCB_TEXT:text ?? ''}});
  assert.equal(result.status, 0, `${command}: ${result.error?.message ?? 'failed'}`);
  return result.stdout?.trimEnd();
}
try {
  const help = spawnSync(program, ['--help'], {encoding:'utf8', timeout:5000});
  assert.equal(help.status, 0, help.error?.message);
  assert.match(help.stdout, /OpenClipboard\s+Usage: ocb /);
  const {url, done, api:local} = await start(47393);
  const page = await (await fetch(url.origin)).text();
  assert.match(page, /<title>OpenClipboard/);
  for (const path of ['/openclipboard.png', '/wordmark.png']) {
    assert(page.includes(`src="${path}"`));
    const image = await fetch(url.origin + path);
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.equal(Buffer.from(await image.arrayBuffer()).readUInt32BE(), 0x89504e47);
  }
  const assets = ['/style.css', '/app.js', '/openclipboard.png'];
  await Promise.all(Array.from({length:16}, () => assets).flat().map(async path => {
    const response = await fetch(url.origin + path);
    assert.equal(response.status, 200);
    assert((await response.arrayBuffer()).byteLength > 0);
  }));
  const own = (await local('invite')).invite;
  await assert.rejects(local('connect', {name:`${url.origin}/#${own}`}), /own invitation/);
  assert.equal((await local('list')).devices.length, 1);
  const line = `Private dashboard: ${url.href}`;
  await assert.rejects(local('add', {kind:'text'}, Buffer.from(line)), /links private/);
  const cancelled = (await local('invite')).invite;
  await local('cancel', {name:cancelled});
  await device(url, cancelled)('join', {name:'Expired'}, undefined, 401);
  const invite = device(url, (await local('invite')).invite);
  await local('cancel', {name:own});
  const phone = device(url, (await invite('join', {name:'Phone'})).token);
  await invite('join', {name:'Duplicate'}, undefined, 401);
  const peer = await start(47395);
  await peer.api('add', {kind:'text'}, Buffer.from('local only'));
  const before = await peer.api('list');
  await peer.api('connect', {name:`${url.origin}/#${(await local('invite')).invite}`});
  await peer.api('list', {id:before.version, generation:before.generation}, undefined, 412);
  const linked = await peer.api('list');
  assert.equal(linked.peer, 2);
  await peer.api('add', {kind:'text', generation:before.generation}, Buffer.from('stale draft'), 412);
  const bytes = Buffer.alloc(1024 * 1024 + 5, 0xff);
  bytes[1] = 0;
  await local('add', {kind:'file', name:'clip.dat'}, bytes);
  assert.deepEqual(await phone('get', {id:1}), bytes);
  assert.deepEqual(await peer.api('get', {id:1}), bytes);
  const rich = Buffer.from('Café 🌍\0<b>Café 🌍</b>');
  await phone('add', {kind:'rich'}, rich);
  assert.deepEqual(await local('get', {id:2}), rich);
  await local('pin', {id:2, enabled:true});
  await local('clear');
  const list = await phone('list');
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].preview, 'Café 🌍');
  assert.equal(list.items[0].pinned, true);
  await local('pause', {enabled:true});
  await phone('get', {id:2}, undefined, 423);
  await peer.api('list', {}, undefined, 423);
  await local('pause', {enabled:false});
  await peer.api('add', {kind:'text'}, Buffer.from('desktop'));
  assert.equal((await phone('latest', {id:3})).text, 'desktop');
  assert.equal((await local('list')).items[1].source, 2);
  await peer.api('disconnect');
  await peer.api('delete', {id:1, generation:linked.generation}, undefined, 412);
  assert.equal((await peer.api('list')).items[0].preview, 'local only');
  await peer.api('stop');
  assert.equal((await peer.done)[0], 0);
  if (process.env.OCB_TEST_CLIPBOARD) {
    systemClipboard('private until sync is on');
    await local('send', {enabled:true});
    await local('receive', {enabled:true});
    await sleep(2000);
    await phone('add', {kind:'text'}, Buffer.from('from phone é🌍'));
    assert.equal(systemClipboard(), 'from phone é🌍');
    await sleep(2000);
    assert.equal((await local('list')).items.at(-1).source, 1, 'received text was sent back');
    systemClipboard('from desktop é🌍');
    let copied;
    for (let i = 0; i < 25 && copied?.source !== 0; i++) {
      await sleep(200);
      copied = (await local('list')).items.at(-1);
    }
    assert.equal(copied.preview, 'from desktop é🌍');
    const previews = (await phone('list')).items.map(item => item.preview);
    assert(!previews.includes('private until sync is on'), 'sent text copied before sync was on');
    console.log('System clipboard passed: both directions, no echo, nothing sent early.');
  }
  await local('remove', {id:1});
  await phone('list', {}, undefined, 401);
  await local('stop');
  assert.equal((await done)[0], 0);
  console.log('OpenClipboard passed: command help, dashboard, two desktops and a browser client.');
} finally {
  clearTimeout(timeout);
  shutdown();
}
