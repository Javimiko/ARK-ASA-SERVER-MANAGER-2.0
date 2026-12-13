// Runs the MCP tools against a fake local API, so it needs neither the app nor game servers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer as createHttpServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

const calls = [];
const fakeApp = createHttpServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const reply = (o) => res.end(JSON.stringify(o));
    if (req.headers.authorization !== 'Bearer t0k') return reply({ ok: false, error: 'unauthorized' });
    const { cmd, args } = JSON.parse(body);
    calls.push(cmd);
    const server = { id: 1, name: 'Genesis', serverType: 'ASA', status: 'Stopped', ipAddress: '',
      ports: { gamePort: 7779, queryPort: 27017, rconPort: 27022 }, config: { mapName: 'Genesis_WP', adminPassword: 'secret' } };
    if (cmd === 'get_all_servers') return reply({ ok: true, result: [server] });
    if (cmd === 'get_server_by_id') return reply({ ok: true, result: args.serverId === 1 ? server : null });
    if (cmd === 'rcon_connect') return reply({ ok: true, result: { success: args.password === 'secret' } });
    if (cmd === 'rcon_send_command') return reply({ ok: true, result: { success: true, message: `ran ${args.command}` } });
    reply({ ok: false, error: `Command ${cmd} not found` });
  });
});
await new Promise((r) => fakeApp.listen(0, '127.0.0.1', r));

const dir = mkdtempSync(join(tmpdir(), 'ark-mcp-'));
process.env.ARK_MANAGER_API_FILE = join(dir, 'local_api.json');
writeFileSync(process.env.ARK_MANAGER_API_FILE, JSON.stringify({ url: `http://127.0.0.1:${fakeApp.address().port}`, token: 't0k' }));

const { createServer } = await import('./server.mjs');
const [a, b] = InMemoryTransport.createLinkedPair();
await createServer().connect(a);
const client = new Client({ name: 'test', version: '0' });
await client.connect(b);
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  return { error: !!r.isError, text: r.content[0].text };
};

test('list_servers summarizes servers without passwords', async () => {
  const r = await call('list_servers');
  assert.equal(r.error, false);
  assert.equal(JSON.parse(r.text)[0].map, 'Genesis_WP');
  assert.ok(!r.text.includes('secret'));
});

test('rcon_command connects with the server settings first', async () => {
  calls.length = 0;
  const r = await call('rcon_command', { serverId: 1, command: 'SaveWorld' });
  assert.equal(r.error, false);
  assert.deepEqual(calls, ['get_server_by_id', 'rcon_connect', 'rcon_send_command']);
  assert.match(r.text, /ran SaveWorld/);
});

test('app errors come back as tool errors', async () => {
  const r = await call('invoke', { cmd: 'nope' });
  assert.equal(r.error, true);
  assert.match(r.text, /not found/);
});

test('search_commands finds real catalog entries', async () => {
  const r = await call('search_commands', { query: 'start_server' });
  assert.ok(JSON.parse(r.text).some((c) => c.name === 'start_server'));
});

test.after(async () => {
  await client.close();
  fakeApp.close();
});
