# API local para el MCP

Esta rama (`mcp-local-api`) añade al manager una API HTTP local para que una herramienta externa, como un servidor MCP, pueda usar **cualquier comando** de la app: los mismos que usa su interfaz.

## Cómo funciona

- Al arrancar, la app escucha en `http://127.0.0.1:30200`. Solo acepta conexiones del propio PC.
- En cada arranque genera un token nuevo y lo escribe, junto con la URL, en `%APPDATA%\com.ark.asaservermanager\local_api.json`:

  ```json
  { "url": "http://127.0.0.1:30200", "token": "…", "pid": 1234 }
  ```

- Cada petición tiene que llevar la cabecera `Authorization: Bearer <token>`.
- La API reenvía la llamada a la ventana de la app, que ejecuta el comando con `invoke` igual que si pulsaras un botón. Por eso funciona con todos los comandos sin código adicional por cada uno, y los comandos que añadan versiones futuras también funcionarán.
- La ventana tiene que estar abierta o minimizada en la bandeja. Si cierras la app, la API se cierra con ella.

Código: [`src-tauri/src/services/local_api.rs`](../../src-tauri/src/services/local_api.rs).

## Rutas

| Ruta | Cuerpo | Respuesta |
|---|---|---|
| `GET /health` | — | `{"ok":true,"version":"4.6.37"}` |
| `POST /invoke` | `{"cmd":"…","args":{…},"timeoutSecs":120}` | `{"ok":true,"result":…}` o `{"ok":false,"error":…}` |

- `args` usa los nombres de argumento en camelCase, como en la interfaz (`serverId`, no `server_id`).
- `timeoutSecs` es opcional: por defecto 120 s y como máximo 3 h. Súbelo para instalar o actualizar servidores.
- Los comandos del plugin de organización se llaman `plugin:server-org|<nombre>`.

## Catálogo de comandos

[`commands.json`](commands.json) lista los 423 comandos con sus argumentos y su tipo de retorno. Se regenera con:

```powershell
node scripts/gen-command-catalog.mjs
```

El MCP puede leerlo para generar sus herramientas, o exponer unas pocas a mano y dejar una genérica `invoke` para el resto.

Comandos útiles para empezar:

| Qué | Comando | Argumentos |
|---|---|---|
| Listar servidores | `get_all_servers` | — |
| Arrancar | `start_server` | `serverId`, `updateOnStart` |
| Parar | `stop_server` | `serverId` |
| Versión instalada / última | `get_server_version` / `get_latest_server_version` | `serverId` / — |
| Comando RCON | `rcon_send_command` | `serverId`, `command` |
| Jugadores conectados | `rcon_get_players` | `serverId` |

## Ejemplo (PowerShell)

```powershell
$api = Get-Content "$env:APPDATA\com.ark.asaservermanager\local_api.json" | ConvertFrom-Json
$h = @{ Authorization = "Bearer $($api.token)" }
Invoke-RestMethod "$($api.url)/invoke" -Method Post -Headers $h -ContentType 'application/json' -Body '{"cmd":"get_all_servers"}'
```

## Seguridad

- Solo escucha en `127.0.0.1`. Una página web podría llegar a ese puerto, pero sin el token recibe un `401`.
- El token da el mismo poder que la interfaz: arrancar y borrar servidores, cambiar la configuración, etc. Trátalo como una contraseña.

## Limitaciones conocidas

- No reenvía los eventos de progreso de la app (descargas, logs en directo). Las llamadas devuelven el resultado final.
- En este fork, el actualizador integrado apunta a `Javimiko/ARK-ASA-SERVER-MANAGER-2.0` y verifica las descargas con una clave propia, cuya parte privada está en `%USERPROFILE%\.tauri\ark-server-manager.key` (no está en el repositorio). Así, una versión del repositorio original no sustituye a esta.
- Para compilar el instalador con las firmas del actualizador:

  ```powershell
  npx tauri build --bundles nsis
  npx tauri signer sign -f "$env:USERPROFILE\.tauri\ark-server-manager.key" -p '""' "src-tauri\target\release\bundle\nsis\ARK Server Manager_<versión>_x64-setup.exe"
  ```

  El `build` avisará de que falta la clave de firma y no generará el `.sig`; el segundo comando lo crea. (Pasar la clave sin contraseña por variables de entorno deja el `build` esperando una contraseña).
