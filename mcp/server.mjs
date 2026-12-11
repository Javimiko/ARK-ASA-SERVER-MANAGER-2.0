#!/usr/bin/env node
// MCP server for ARK Server Manager. Talks to the app's local API (see docs/local-api/README.md):
// the app must be running, built from a branch that includes services/local_api.rs.
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const API_FILE =
  process.env.ARK_MANAGER_API_FILE ??
  join(process.env.APPDATA ?? '', 'com.ark.asaservermanager', 'local_api.json');
const CATALOG = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'local-api', 'commands.json');

// Re-read on every call: the app writes a new token each time it starts.
function apiInfo() {
  try {
    return JSON.parse(readFileSync(API_FILE, 'utf8'));
  } catch {
    throw new Error(`ARK Server Manager is not running (or has no local API): cannot read ${API_FILE}`);
  }
}

export async function invoke(cmd, args = {}, timeoutSecs = 120) {
  const { url, token } = apiInfo();
  let res;
  try {
    res = await fetch(`${url}/invoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ cmd, args, timeoutSecs }),
    });
  } catch (e) {
    throw new Error(`ARK Server Manager is not reachable at ${url}: ${e.cause?.message ?? e.message}`);
  }
  const body = await res.json();
  if (!body.ok) throw new Error(typeof body.error === 'string' ? body.error : JSON.stringify(body.error));
  return body.result;
}

const text = (value) => ({
  content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
});

// Wraps a handler so app errors come back to the model as tool errors instead of crashing.
const tool = (fn) => async (args) => {
  try {
    return text(await fn(args));
  } catch (e) {
    return { ...text(e.message), isError: true };
  }
};

// RCON commands need an open session; the UI opens it with the server's own settings.
async function ensureRcon(serverId) {
  const s = await invoke('get_server_by_id', { serverId });
  if (!s) throw new Error(`Server ${serverId} not found`);
  const ip = s.ipAddress?.trim();
  const address = !ip || ip === '0.0.0.0' || ip.toLowerCase() === 'localhost' ? '127.0.0.1' : ip;
  const r = await invoke('rcon_connect', {
    serverId,
    address,
    port: s.ports.rconPort,
    password: s.config.adminPassword,
  });
  if (r && r.success === false) throw new Error(`RCON connect failed: ${r.message ?? JSON.stringify(r)}`);
}

const serverId = z.number().int().describe('Server id, as returned by list_servers');

export function createServer() {
  const server = new McpServer({ name: 'ark-server-manager', version: '0.1.0' });

  server.registerTool(
    'list_servers',
    {
      description: 'List every server the manager knows: id, name, map, status and ports.',
      annotations: { readOnlyHint: true },
    },
    tool(async () =>
      (await invoke('get_all_servers')).map((s) => ({
        id: s.id,
        name: s.name,
        type: s.serverType,
        map: s.config?.mapName,
        status: s.status,
        ports: s.ports,
        installPath: s.installPath,
        lastStarted: s.lastStarted,
      })),
    ),
  );

  server.registerTool(
    'start_server',
    {
      description: 'Start a server. Set updateOnStart to update it through SteamCMD first.',
      inputSchema: { serverId, updateOnStart: z.boolean().default(false) },
    },
    tool(async ({ serverId, updateOnStart }) => {
      await invoke('start_server', { serverId, updateOnStart }, updateOnStart ? 3 * 60 * 60 : 600);
      return `Server ${serverId} start requested.`;
    }),
  );

  server.registerTool(
    'stop_server',
    {
      description: 'Stop a running server (the manager saves the world before stopping).',
      inputSchema: { serverId },
      annotations: { destructiveHint: true },
    },
    tool(async ({ serverId }) => {
      await invoke('stop_server', { serverId }, 600);
      return `Server ${serverId} stop requested.`;
    }),
  );

  server.registerTool(
    'rcon_command',
    {
      description: 'Send an admin console command through RCON, e.g. "SaveWorld", "ListPlayers", "Broadcast Hello".',
      inputSchema: { serverId, command: z.string().min(1) },
      annotations: { destructiveHint: true },
    },
    tool(async ({ serverId, command }) => {
      await ensureRcon(serverId);
      return invoke('rcon_send_command', { serverId, command });
    }),
  );

  server.registerTool(
    'get_players',
    {
      description: 'List the players connected to a running server.',
      inputSchema: { serverId },
      annotations: { readOnlyHint: true },
    },
    tool(async ({ serverId }) => {
      await ensureRcon(serverId);
      return invoke('rcon_get_players', { serverId });
    }),
  );

  server.registerTool(
    'search_commands',
    {
      description:
        'Search the manager\'s internal commands (backups, mods, config, clusters, scheduler, Discord...) by name. ' +
        'Returns each command\'s arguments, to call it with the invoke tool.',
      inputSchema: { query: z.string().describe('Words to match in the command or module name, e.g. "backup"') },
      annotations: { readOnlyHint: true },
    },
    tool(async ({ query }) => {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const all = JSON.parse(readFileSync(CATALOG, 'utf8'));
      const hits = all.filter((c) => words.every((w) => `${c.module}::${c.name}`.toLowerCase().includes(w)));
      return hits.length ? hits.slice(0, 40) : `No command matches "${query}".`;
    }),
  );

  server.registerTool(
    'invoke',
    {
      description:
        'Call any manager command by name, exactly as its UI does. Find the name and arguments with search_commands. ' +
        'Arguments use camelCase (serverId). This can change or delete servers, configs and saves.',
      inputSchema: {
        cmd: z.string().describe('Command name, e.g. "create_backup" or "plugin:server-org|create_folder"'),
        args: z.record(z.string(), z.any()).default({}),
        timeoutSecs: z.number().int().positive().max(10800).default(120),
      },
      annotations: { destructiveHint: true },
    },
    tool(({ cmd, args, timeoutSecs }) => invoke(cmd, args, timeoutSecs)),
  );

  return server;
}

const isMain = process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  await createServer().connect(new StdioServerTransport());
}
