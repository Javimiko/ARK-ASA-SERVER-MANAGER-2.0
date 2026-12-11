# MCP de ARK Server Manager

Servidor MCP que controla ARK Server Manager a través de su [API local](../docs/local-api/README.md). Necesita que la app esté abierta, compilada desde la rama que incluye la API (`mcp-local-api`).

## Herramientas

| Herramienta | Qué hace |
|---|---|
| `list_servers` | Lista los servidores: id, nombre, mapa, estado, puertos y ruta. No devuelve contraseñas |
| `start_server` | Arranca un servidor; con `updateOnStart` lo actualiza antes con SteamCMD |
| `stop_server` | Para un servidor |
| `rcon_command` | Envía un comando de admin por RCON (`SaveWorld`, `Broadcast …`, `KickPlayer …`). Abre la sesión RCON si hace falta |
| `get_players` | Lista los jugadores conectados |
| `search_commands` | Busca entre los 423 comandos internos de la app (backups, mods, configuración, clústeres, Discord…) |
| `invoke` | Ejecuta cualquier comando interno por su nombre, con sus argumentos en camelCase |

## Instalación

```powershell
cd C:\Proyectos\ARK-Server-Manager\mcp
npm install
```

### Claude Code

```powershell
claude mcp add ark-server-manager -- node C:\Proyectos\ARK-Server-Manager\mcp\server.mjs
```

### Claude Desktop

En `%APPDATA%\Claude\claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "ark-server-manager": {
      "command": "node",
      "args": ["C:\\Proyectos\\ARK-Server-Manager\\mcp\\server.mjs"]
    }
  }
}
```

## Pruebas

```powershell
npm test
```

Las pruebas usan una API falsa, así que no necesitan la app ni los servidores.

## Variables de entorno

- `ARK_MANAGER_API_FILE`: ruta del `local_api.json` si no está en `%APPDATA%\com.ark.asaservermanager\`.
