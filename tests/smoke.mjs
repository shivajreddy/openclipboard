// Run after building. Only talks to loopback, and ocb's own files go to a temporary folder.
// The system clipboard is left alone unless OCB_TEST_CLIPBOARD is set, which overwrites it.
// CI does that on each platform.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';

const windows = process.platform === 'win32';
const program = process.argv[2] || (windows ? './ocb.exe' : './ocb');
const url = 'http://127.0.0.1:47393', provider = 'http://127.0.0.1:47391';
const folder = await mkdtemp(join(tmpdir(), 'ocb-'));
const env = {...process.env, LOCALAPPDATA:folder, XDG_STATE_HOME:folder};
// On macOS and Linux, a script stands in for the command that opens the browser.
const opener = join(folder, process.platform === 'darwin' ? 'open' : 'xdg-open');
if (!windows) {
  await writeFile(opener, '#!/bin/sh\nprintf %s "$1" > "$0.txt"\n', {mode:0o755});
  env.PATH = `${folder}:${env.PATH}`;
}
const serverOptions = [`--url=${url}`, `--issuer=${provider}/`, '--client-id=ocb', '--listen=127.0.0.1:47393',
  `--data=${folder}`, `--ntfy=${provider}`];
const sha256 = (text, encoding) => createHash('sha256').update(text).digest(encoding);

// A sign-in provider and an ntfy server in one.
const codes = new Map(), announced = [];
let claims = {};
const fake = createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  if (request.url === '/.well-known/openid-configuration') {
    response.end(JSON.stringify({issuer:provider, authorization_endpoint:provider + '/authorize', token_endpoint:provider + '/token'}));
  } else if (request.url === '/token') {
    const form = Object.fromEntries(new URLSearchParams(body)), asked = codes.get(form.code);
    codes.delete(form.code);
    const valid = asked && form.grant_type === 'authorization_code' && form.client_id === asked.client_id
      && form.redirect_uri === asked.redirect_uri && sha256(form.code_verifier, 'base64url') === asked.code_challenge;
    if (!valid) return response.writeHead(400).end();
    const token = {iss:provider, aud:['other', asked.client_id], nonce:asked.nonce, exp:Date.now() / 1000 + 60 | 0, ...claims};
    response.end(JSON.stringify({id_token:['{}', JSON.stringify(token), 'signature'].map(part => Buffer.from(part).toString('base64url')).join('.')}));
  } else {
    announced.push({topic:request.url, title:request.headers.title, body});
    response.end('{}');
  }
}).listen(47391, '127.0.0.1');

const processes = [];
function run(args) {
  const child = spawn(program, args, {stdio:['ignore', 'ignore', 'pipe'], env});
  child.output = '';
  child.stderr.setEncoding('utf8').on('data', text => child.output += text);
  processes.push(child);
  return child;
}
const shutdown = () => { processes.forEach(child => child.kill()); fake.close(); };
const timeout = setTimeout(() => { console.error('The test took too long.'); shutdown(); process.exit(1); }, 150000);

async function until(what, check) {
  for (let i = 0; i < 200; i++) {
    const value = await check();
    if (value) return value;
    await sleep(100);
  }
  throw Error(`Timed out waiting for ${what}.\n${processes.map(child => child.output).join('\n')}`);
}
async function serve() {
  const server = run(['serve', ...serverOptions]);
  await until('the server', () => fetch(url).then(response => response.ok, () => false));
  return server;
}

async function signIn(agent, answer = {}) {
  const login = await fetch(url + '/login', {redirect:'manual'});
  const target = new URL(login.headers.get('location'), url);
  assert.equal(target.origin + target.pathname, provider + '/authorize');
  const asked = Object.fromEntries(target.searchParams);
  assert.equal(asked.redirect_uri, url + '/callback');
  const code = randomBytes(8).toString('hex');
  codes.set(code, asked);
  const back = await fetch(`${asked.redirect_uri}?${new URLSearchParams({code, state:asked.state, ...answer})}`, {
    redirect:'manual', headers:{'user-agent':agent, cookie:login.headers.getSetCookie()[0].split(';')[0]}
  });
  assert.equal(back.status, 303);
  return {to:back.headers.get('location'), cookie:back.headers.getSetCookie()[0]?.split(';')[0]};
}
async function api(headers, op, fields = {}, data = '', status = 200) {
  const response = await fetch(url + '/api', {method:'POST', headers, body:Buffer.concat([Buffer.from(JSON.stringify({op, ...fields}) + '\n'), Buffer.from(data)])});
  assert.equal(response.status, status, `${op} status ${response.status}`);
  if (status !== 200) return;
  if (op === 'get') return Buffer.from(await response.arrayBuffer());
  const value = await response.json();
  assert(!value.error, `${op}: ${value.error}`);
  return value;
}
async function browser(agent) {
  const {to, cookie} = await signIn(agent);
  assert.equal(to, '/');
  return api.bind(null, {cookie, origin:url});
}
async function listen(headers, since = 0) {
  const closing = new AbortController();
  const response = await fetch(`${url}/events?since=${since}`, {headers, signal:closing.signal});
  assert.equal(response.headers.get('content-type'), 'text/event-stream');
  assert.equal(response.headers.get('x-accel-buffering'), 'no');
  const events = [];
  (async () => {
    let text = '';
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      const lines = (text + chunk).split('\n');
      text = lines.pop();
      events.push(...lines.filter(line => line.startsWith('data: ')).map(line => JSON.parse(line.slice(6))));
    }
  })().catch(() => {});
  return {events, close:() => closing.abort()};
}
function systemClipboard(text) {
  const copy = text !== undefined;
  const [command, ...args] = {
    win32:['pwsh', '-NoProfile', '-Command', copy ? '$input | Set-Clipboard'
      : '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Clipboard -Raw'],
    darwin:[copy ? 'pbcopy' : 'pbpaste'],
    linux:process.env.WAYLAND_DISPLAY ? [copy ? 'wl-copy' : 'wl-paste']
      : ['xclip', '-selection', 'clipboard', copy ? '-in' : '-out']
  }[process.platform];
  // The Linux tools keep running to serve the copy, so waiting for their output would hang.
  const result = spawnSync(command, args, {input:text, encoding:'utf8', timeout:15000, maxBuffer:2 ** 24,
    stdio:['pipe', copy ? 'ignore' : 'pipe', 'ignore'], env:{...process.env, LC_ALL:'en_US.UTF-8'}});
  assert.equal(result.status, 0, `${command}: ${result.error?.message ?? 'failed'}`);
  return result.stdout?.trimEnd();
}

try {
  const help = spawnSync(program, ['--help'], {encoding:'utf8', timeout:5000});
  assert.equal(help.status, 0, help.error?.message);
  assert.match(help.stdout, /^OpenClipboard \d+\.\d+\.\d+\n[^]*ocb connect[^]*ocb serve/);
  assert.equal(spawnSync(program, ['serve', '--url=http://example.com'], {timeout:5000}).status, 1);

  let server = await serve();
  const page = await (await fetch(url)).text();
  assert.match(page, /<title>OpenClipboard/);
  for (const [, path] of page.matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
    const response = await fetch(url + path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
    if (path.endsWith('.png')) assert.equal(Buffer.from(await response.arrayBuffer()).readUInt32BE(), 0x89504e47);
  }
  assert.equal((await fetch(url, {method:'POST', body:'from a stranger'})).status, 413);

  await api({origin:url}, 'list', {}, '', 401);
  assert.equal((await fetch(url + '/events')).status, 401);
  assert.equal((await fetch(url + '/text')).status, 401);
  assert.equal((await signIn('x', {state:'x'})).to, '/#error=expired');
  assert.equal((await fetch(url + '/callback?error=access_denied', {redirect:'manual'})).headers.get('location'), '/#error=expired');
  for (const wrong of [{iss:'https://example.com'}, {aud:'other'}, {nonce:'x'}, {exp:1}]) {
    claims = wrong;
    assert.equal((await signIn('x')).to, '/#error=provider', JSON.stringify(wrong));
  }
  claims = {aud:'ocb'};

  const laptop = await browser('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
  const {cookie} = await signIn('Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X)');
  const phone = api.bind(null, {cookie, origin:url});
  await api({cookie, origin:'https://example.com'}, 'list', {}, '', 403);
  await api({cookie}, 'list', {}, '', 403);
  assert.deepEqual((await phone('list')).devices.map(device => device.name), ['Windows', 'iPhone']);

  const bytes = Buffer.alloc(1024 * 1024 + 5, 0xff);
  bytes[1] = 0;
  await laptop('add', {kind:'file', name:'clip.dat'}, bytes);
  const [file] = (await phone('list')).items;
  assert.deepEqual(await phone('get', {id:file.id}), bytes);
  const rich = Buffer.from('Café 🌍\0<b>Café 🌍</b>');
  await phone('add', {kind:'rich'}, rich);
  await laptop('pin', {id:file.id + 1, enabled:true});
  await laptop('clear');
  const list = await phone('list');
  assert.deepEqual(list.items.map(item => [item.preview, item.pinned, item.from_name]), [['Café 🌍', true, 'iPhone']]);
  assert.deepEqual(await phone('list', {id:list.version}), {same:true});
  await phone('get', {id:file.id}, '', 404);

  const key = 'shortcut', shortcut = {authorization:`Bearer ${key}`};
  const {topic} = await phone('connect', {kind:'key', name:'Shortcuts', hash:sha256(key, 'hex'), enabled:true});
  assert.equal(topic, `${provider}/ocb-${sha256(key, 'hex').slice(0, 24)}`);
  const text = async (body, status = 204) =>
    assert.equal((await fetch(url + '/text', {method:'POST', headers:shortcut, body})).status, status);
  assert.equal(await (await fetch(url + '/text', {headers:shortcut})).text(), 'Café 🌍');
  await text('from the iPhone');
  await sleep(1500);
  assert.deepEqual(announced, [], 'the iPhone was told about its own text');
  await laptop('pause', {enabled:true});
  await text('while paused', 423);
  await laptop('pause', {enabled:false});
  const stream = await listen({cookie});
  await until('the browser to be online', async () => (await laptop('list')).devices[1].online);
  await laptop('add', {kind:'text'}, 'from the laptop');
  await until('a live update', () => stream.events.length > 2);
  await until('an announcement', () => announced.length);
  assert.deepEqual(announced, [{topic:new URL(topic).pathname, title:'OpenClipboard', body:'New text'}]);
  stream.close();
  await until('the browser to be offline', async () => !(await laptop('list')).devices[1].online);

  if (process.env.OCB_TEST_CLIPBOARD) systemClipboard('copied before connecting');
  const client = run(windows ? ['connect', url, '--no-open'] : ['connect', url]);
  const [link, hash, name] = await until('the approval link', () => client.output.match(/http\S+#connect=([0-9a-f]{64})&name=(\S+)/));
  if (!windows) {
    assert.equal(await until('the browser to open', () => readFile(opener + '.txt', 'utf8').catch(() => '')), link);
    assert.equal((await stat(join(folder, 'openclipboard/connection'))).mode & 0o077, 0, 'other users can read the key');
  }
  assert(client.output.includes(`code ${hash.slice(0, 4)}-${hash.slice(4, 8)}`));
  await laptop('connect', {kind:'desktop', name:decodeURIComponent(name), hash});
  const desktop = async () => (await laptop('list')).devices.find(device => device.kind === 'desktop' && device.online);
  const {id} = await until('the computer to connect', desktop);
  assert.match(spawnSync(program, ['connect'], {encoding:'utf8', timeout:5000, env}).stderr, /already connected here/);

  if (process.env.OCB_TEST_CLIPBOARD) {
    const newest = async () => (await laptop('list')).items.at(-1);
    await sleep(2000);
    assert.notEqual((await newest()).source, id, 'an old copy was sent');
    const long = 'from phone é🌍 "\\ ' + 'x'.repeat(700000);
    for (const text of ['from phone é🌍', long]) {
      await phone('add', {kind:'text'}, text);
      await until('the text to arrive', () => systemClipboard() === text);
    }
    await sleep(2000);
    assert.notEqual((await newest()).source, id, 'received text was sent back');
    systemClipboard('from desktop é🌍');
    const copied = await until('the copy to be sent', async () => {
      const item = await newest();
      return item.source === id && item;
    });
    assert.equal(copied.preview, 'from desktop é🌍');
    server.kill();
    await once(server, 'exit');
    systemClipboard('copied while the server was off');
    server = await serve();
    await until('the late copy', async () => (await newest())?.preview === 'copied while the server was off');
    console.log('System clipboard passed: both directions, no echo, nothing sent early or lost.');
  } else {
    server.kill();
    await once(server, 'exit');
    server = await serve();
  }
  const {version, devices} = await phone('list');
  assert(version > list.version, 'the browser would keep showing the old history');
  assert.deepEqual(devices.map(device => device.kind), ['browser', 'browser', 'key', 'desktop']);
  await until('the computer to reconnect', desktop);

  await laptop('remove', {id});
  assert.equal((await once(client, 'exit'))[0], 1);
  assert.match(client.output, /signed out/);
  await phone('remove', {id:(await phone('list')).me});
  await phone('list', {}, '', 401);
  console.log('OpenClipboard passed: sign-in, browsers, Shortcuts, a connected computer and a restart.');
} catch (error) {
  console.error(processes.map(child => child.output).join('\n'));
  throw error;
} finally {
  clearTimeout(timeout);
  shutdown();
  await rm(folder, {recursive:true, force:true, maxRetries:10, retryDelay:200});
}
