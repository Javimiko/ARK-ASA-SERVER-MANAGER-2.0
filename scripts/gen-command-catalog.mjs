// Builds docs/local-api/commands.json: every Tauri command the local API can invoke,
// with the argument names (as the invoke call expects them) and Rust types.
// Run: node scripts/gen-command-catalog.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src-tauri', 'src');

// Injected by Tauri, never sent by the caller.
const INJECTED = /^(tauri::)?(State|AppHandle|Window|WebviewWindow|Webview)\b|^&?tauri::/;

const camel = (s) => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

function handlerPaths(file, marker) {
  const text = readFileSync(file, 'utf8');
  const start = text.indexOf('generate_handler![', text.indexOf(marker));
  const end = text.indexOf(']', start + 'generate_handler!['.length);
  return text
    .slice(start + 'generate_handler!['.length, end)
    .split('\n')
    .map((l) => l.replace(/\/\/.*/, '').trim().replace(/,$/, ''))
    .filter(Boolean);
}

function sourceFile(modPath) {
  const base = join(src, ...modPath);
  return [`${base}.rs`, join(base, 'mod.rs')].find(existsSync);
}

// Splits "a: T<X, Y>, b: U" on top-level commas only.
function splitParams(s) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if ('<([{'.includes(ch)) depth++;
    if ('>)]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((p) => p.trim()).filter(Boolean);
}

const allRust = readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.rs')).map((f) => join(src, f));

function describe(fullPath, invokeName) {
  const parts = fullPath.replace(/^crate::/, '').split('::');
  const fn = parts.pop();
  const re = new RegExp(`#\\[tauri::command([^\\]]*)\\]\\s*(?:#\\[[^\\]]*\\]\\s*)*pub\\s+(async\\s+)?fn\\s+${fn}\\s*(<[^>]*>)?\\s*\\(([\\s\\S]*?)\\)\\s*(->\\s*([^{]+))?\\{`);
  // Re-exported commands live in another file: fall back to searching every source file.
  const file = sourceFile(parts);
  const candidates = file ? [file, ...allRust] : allRust;
  let m = null;
  for (const c of candidates) if ((m = readFileSync(c, 'utf8').match(re))) break;
  if (!m) return { name: invokeName, module: parts.join('::'), error: 'signature not found' };
  const snake = /rename_all\s*=\s*"snake_case"/.test(m[1]);
  const args = splitParams(m[4])
    .map((p) => p.replace(/^mut\s+/, ''))
    .map((p) => {
      const i = p.indexOf(':');
      return { rust: p.slice(0, i).trim(), type: p.slice(i + 1).trim().replace(/\s+/g, ' ') };
    })
    .filter((a) => !INJECTED.test(a.type))
    .map((a) => ({ name: snake ? a.rust : camel(a.rust), type: a.type, optional: a.type.startsWith('Option<') }));
  return {
    name: invokeName,
    module: parts.join('::'),
    args,
    returns: (m[6] || '()').trim().replace(/\s+/g, ' '),
  };
}

const commands = handlerPaths(join(src, 'lib.rs'), '.invoke_handler(').map((p) =>
  describe(p, p.split('::').pop()),
);
// Commands of the inlined "server-org" plugin are invoked as plugin:server-org|<name>.
const orgFile = join(src, 'commands', 'server_organization.rs');
for (const p of handlerPaths(orgFile, 'PluginBuilder::new')) {
  const fn = p.split('::').pop();
  commands.push(describe(`commands::server_organization::${fn}`, `plugin:server-org|${fn}`));
}

const outDir = join(root, 'docs', 'local-api');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'commands.json'), JSON.stringify(commands, null, 2) + '\n');
const broken = commands.filter((c) => c.error);
console.log(`${commands.length} commands written, ${broken.length} unresolved`);
for (const b of broken) console.log(`  ${b.module}::${b.name}: ${b.error}`);
