# Rediseño visual del frontend: fase 0

Rama: `ui-redesign` (desde `mcp-local-api`). Este documento no cambia código de la app. Recoge el inventario de pantallas, el cruce con los objetivos, la propuesta de navegación y sistema visual, y el plan por fases.

## Decisiones (2026-12-11)

- **Estilo visual:** A, Ámbar (sección 3.2).
- **Se elimina la UI de:** ASE, Discord, IA (asistente, copiloto y diagnóstico de crash con IA) y Wiki. Se hace antes de la fase 1, como fase de limpieza, para no rediseñar código que va a desaparecer. Los comandos del backend se mantienen.
- **Fase 10:** se eliminan además los plugins de AsaApi, el traductor de chat, el anticheat, los 10 temas y el aviso de donación. Se mantienen la organización de servidores, tribe logs, UPnP, afinidad de CPU (`Hardware`) y el chat entre servidores (`CrossChatConfigDialog`).
- **Fase 10, pantallas antiguas:** se borran `ServerManager`, `ModManager`, `RconConsole`, `Scheduler` y `ConfigEditor`. Antes, la página de Mods recibe el explorador de CurseForge y la página del servidor, el menú «Más» (copiar, mover, borrar) y la automatización. Exportar perfil, Crash Doctor y convertir una partida de un jugador desaparecen de la UI.
- **Prioridad de pantallas:** la propuesta en 3.4.
- **Gestión de clústeres sencilla (prioridad alta):** la fase 2 incluye crear un clúster, asignarle servidores, fijar la carpeta y el ID del clúster, y arrancar, parar o reiniciar el clúster entero con arranque escalonado, todo en una sola pantalla. Sustituye a `ClusterManager`, `EditClusterDialog`, `VisualClusterBuilder` y `CrossChatConfigDialog`, que hoy reparten esto en varios diálogos.

### Limpieza hecha (rama `ui-redesign`)

- Eliminados `src/ase/` (salvo `creatures.ts`, que se mueve a `src/data/` porque lo usa `DinoSpawnEditor`), las rutas `/ase/*`, el selector ASA/ASE (`WelcomeOverlay`, `GameTransitionHero`, `gameStore`) y los assets de ASE.
- Eliminadas las páginas y componentes de Discord, el asistente de IA y el copiloto (`components/ai`, `utils/ai*`, `aiStore`, `copilotStore`, `crashNotificationStore`), la sección de IA de Ajustes y la Wiki.
- Los avisos `mod_load_failure` y `log_anomaly` del Dashboard, que antes iban al centro de notificaciones de la IA, ahora salen como toast.
- Quitados los wrappers de `utils/tauri.ts` y los tipos que solo usaban ASE y Discord. **Ningún comando de Rust cambia**: el MCP sigue viendo los 423.
- Verificado: `tsc` y `vite build` sin errores, 55 tests en verde y ESLint sin errores nuevos. No se ha probado dentro de Tauri.
- Pendiente: las claves i18n de lo eliminado siguen en `src/i18n/locales` (se limpian al rehacer cada pantalla); `UpdateChecker` aún publica en los webhooks de Discord si había alguno configurado; `assets/intro.mp4` (16 MB) y `assets/logo.png` ya no se usaban antes de este cambio.

### Fase 1 hecha (rama `ui-redesign`)

- Tokens Ámbar en `globals.css` como variables `--c-*` (no chocan con las de los temas antiguos) y mapeados en Tailwind: `canvas`, `surface`, `raised`, `line`, `line-strong`, `ink`, `ink-dim`, `accent` y `state-run|busy|stop|err`. Fuentes `font-ui` (Segoe UI Variable) y `font-code` (Cascadia Mono); tamaños `text-tiny|small|body`. `cn()` aprende esos tamaños para que `tailwind-merge` no los confunda con colores (con test).
- La clase `.shell` aplica `color-scheme: dark`, `accent-color`, `scrollbar-color` y el contorno de foco solo a los contenedores nuevos, para no alterar las páginas antiguas.
- `src/ui/`: `Button`, `IconButton` y `StatusDot` (el estado parado es un anillo hueco, así no depende solo del color, y lleva texto para lectores de pantalla). El resto de componentes de 3.2 se crea cuando una pantalla lo necesite.
- Barra lateral nueva por servidor: Clúster, Mods, Tareas y Backups; lista de servidores con su estado; «+» abre el asistente de instalación; «Más herramientas» (desplegable con `aria-expanded`) lleva a las páginas antiguas sin sitio todavía; al pie, Ajustes e IP pública con botón de copiar.
- Barra de título al estilo de Windows (36 px): nombre, versión (abre el modal de actualización) y botones de ventana. Se mantiene la interceptación del cierre (bandeja o salir). Se quitan el reloj y el indicador de estado.
- Eliminados `TopBar` y `ServerOverviewModal` (solo lo usaba la barra superior). El idioma ya estaba en Ajustes; el enlace a la comunidad de Discord desaparece.
- **Cambio respecto al plan:** no hay prefijo `/legacy/*`. Las páginas antiguas conservan sus rutas porque navegan entre ellas por ruta; las pantallas nuevas usan rutas nuevas y, al sustituir a una antigua, la antigua se borra. Hasta la fase 3, elegir un servidor en la barra lateral lo hace activo y abre `/servers`.
- Verificado: `tsc`, `vite build`, los 55 tests y ESLint sin errores en los archivos nuevos; probado en el navegador con 5 servidores de ejemplo (selección, desplegable, foco con teclado). No se ha probado dentro de Tauri.

### Fase 2 hecha (rama `ui-redesign`)

- Nueva pantalla **Clúster** en `/` (`src/pages/Cluster.tsx`). `/dashboard` y `/clusters` redirigen a ella.
  - Arriba: CPU, RAM y disco del PC (`Meter`) y jugadores totales, refrescados cada 10 s.
  - Barra fija de acciones para los servidores marcados: arrancar (escalonado, 15 s entre servidores), parar, reiniciar, actualizar y guardar mundo. Parar y reiniciar piden confirmación. Si hay servidores desactualizados, aparece «Actualizar desactualizados (n)».
  - Una sección por clúster con su ID, su carpeta y las acciones del clúster entero (arrancar, parar, reiniciar), y debajo la tabla de sus servidores: estado, mapa, jugadores, versión, RAM y puerto, con arrancar o parar en cada fila. Los servidores sin clúster salen en su propia sección.
- **Gestión de clústeres sencilla** (`ClusterForm`): un solo formulario para crear o editar con nombre, ID del clúster, carpeta (con Examinar) y casillas para elegir los servidores. Un servidor que está en otro clúster se mueve al guardar: primero entra en el nuevo y después sale del anterior, para que un fallo no lo deje sin clúster. Si cambia la carpeta, ofrece mover los datos. Eliminar el clúster no toca servidores, partidas ni carpeta.
- El chat entre servidores sigue pendiente de decidir: se conserva `CrossChatConfigDialog` y se abre desde la cabecera del clúster.
- Los avisos que solo escuchaba el Dashboard (cambio de estado, fallo al cargar mods, anomalías del log), el refresco cada 10 s y la comprobación de versiones pasan a `useServerSync`, montado en `AppLayout`, así que funcionan en cualquier pantalla.
- Eliminados `Dashboard`, `ClusterManager`, `EditClusterDialog`, `VisualClusterBuilder`, `PerformanceMonitor`, `SponsorBanner`, `uiStore` y los wrappers sin uso de escaneo y validación de clústeres. Clonar, mover y renombrar servidores siguen en Gestión de servidores; el arranque con Windows, en Ajustes.
- **Sin columna de CPU por servidor:** `get_all_server_health` crea un `System` nuevo en cada llamada, así que su `cpuPercent` probablemente sale siempre 0; no está comprobado con la app abierta (mejora de backend opcional en 3.5). La RAM por servidor solo aparece en los procesos que registra el guardián.
- No se usa `validate_cluster_path`: `create_cluster` y `update_cluster` ya validan la ruta y el error sale en un aviso.
- Verificado: `tsc`, `vite build`, los 55 tests y ESLint sin avisos en los archivos nuevos. Probado en el navegador con respuestas de Tauri simuladas: acciones en masa, edición (añadir y quitar servidores) y creación moviendo un servidor desde otro clúster, comprobando los comandos enviados. **No se ha probado dentro de Tauri ni contra la base de datos real.**

### Fase 3 hecha (rama `ui-redesign`)

- Nueva página de servidor en `/servers/:id` (`src/pages/ServerDetail.tsx`). Se abre desde la lista de servidores de la barra lateral y desde el nombre en la pantalla Clúster.
  - Cabecera: nombre, estado con texto, jugadores, versión (y si está desactualizado), y arrancar o parar, reiniciar, actualizar y guardar mundo.
  - Pestañas: Resumen es la única nueva. Consola, Mods, Config, Backups y Tareas abren las pantallas antiguas; la página marca el servidor como activo al abrirse, así que llegan con él ya elegido. Cada una se sustituye en su fase.
  - Resumen: visibilidad (internet, red local o no visible) con las direcciones pública y local para copiar, RAM y caídas del proceso, puertos con los conflictos marcados, datos de la partida con enlace al clúster, y botones para abrir las carpetas de instalación, configuración, logs y partidas.
- `startServerChecked` (`src/utils/serverActions.ts`, con test): antes de arrancar comprueba si un servidor en marcha usa los mismos puertos y, si es así, pide confirmación. Lo usan la página de servidor y el arranque por fila de la pantalla Clúster. El arranque en masa y el del clúster entero no lo comprueban todavía.
- `ServerManager` **no se borra todavía**: aún tiene renombrar, clonar, mover, eliminar, importar, organización por categorías, Crash Doctor y los interruptores de actualización automática. Se borra cuando esas funciones tengan sitio (fases 8 y 10, o un menú «Más» en la página del servidor). Sigue en «Más herramientas».
- Verificado: `tsc`, `vite build`, 58 tests y ESLint sin avisos en los archivos nuevos. Probado en el navegador con Tauri simulado: arranque con conflicto (cancelar y aceptar), abrir carpeta, pestaña Consola con el servidor activo y un id inexistente. **No se ha probado dentro de Tauri.**

### Fase 4 hecha (rama `ui-redesign`)

- Pestaña Consola en `/servers/:id/console` (`src/pages/ServerConsole.tsx`), dentro de la página del servidor.
  - Log en vivo: carga el final de `ShooterGame.log` (`get_server_logs`) y sigue las líneas nuevas con `start_log_stream` y el evento `server_log_line`. Del evento `server_log` solo toma los avisos `[Manager]` (arranque, parada, caída), porque sus otras líneas repiten las del archivo. Guarda las últimas 2000 líneas.
  - Errores en rojo y avisos en ámbar (`logLevel` en `helpers.ts`, con test). Filtro por texto y «Solo errores y avisos». Sigue el final mientras no subas; si subes, aparece «Ir al final».
  - Comandos RCON con historial (flechas arriba y abajo). La respuesta sale en el mismo log. No hay botón de conectar: el backend se conecta solo cuando el servidor está en marcha, así que con el servidor parado la entrada se desactiva.
  - Comandos rápidos: guardar mundo, listar jugadores, mensaje a todos, poner las 12:00 y borrar dinos salvajes (pide confirmación).
  - Jugadores conectados cada 15 s, con mensaje privado, expulsar y banear (piden confirmación), y desbanear por ID.
- `LogsConsole` borrado; `/logs` lleva a `/`.
- `RconConsole` **no se borra todavía**: tiene funciones que la consola nueva no cubre (comando a todo el clúster, comprobar el guardado, asistente de mantenimiento, dar objetos y los avisos automáticos antes de guardar o borrar dinos). Sigue en «Más herramientas» como «Consola RCON». Hay que decidir qué se queda: el comando al clúster encaja en la pantalla Clúster y el mantenimiento en Tareas (fase 6).
- Verificado: `tsc`, `vite build`, 59 tests y ESLint sin avisos en los archivos nuevos. Probado en el navegador con Tauri simulado y eventos de log: historial y líneas nuevas, aviso del gestor sin duplicados, líneas de otro servidor ignoradas, comando con respuesta, sin respuesta y con error, historial, comandos rápidos (confirmar y cancelar), expulsar, banear, mensaje y desbanear, y un servidor parado. **No se ha probado dentro de Tauri.**

### Fase 5 hecha (rama `ui-redesign`)

- **Servidor › Mods** en `/servers/:id/mods` (`src/pages/ServerMods.tsx`): mods instalados en orden de carga, con activar o desactivar, subir y bajar en el orden y quitar (pide confirmación). «Buscar actualizaciones» compara con CurseForge y marca los mods con versión nueva; «Actualizar» los descarga de nuevo. Con el servidor en marcha siempre reinicia (sus carpetas de mods no se pueden sustituir mientras corre) y deja elegir el aviso a los jugadores: sin aviso, 5, 10 o 15 min.
- **Mods** en `/mods` (`src/pages/Mods.tsx`), la entrada «Gestión de mods» de la barra lateral: pegas nombres, IDs o enlaces de CurseForge, uno por línea, y busca cada nombre en CurseForge de uno en uno.
  - De cada nombre propone la coincidencia exacta o, si no la hay, la más parecida, y deja elegir otra de los 8 primeros resultados o no añadirlo. Las líneas que repiten un mod se marcan y se añaden una sola vez.
  - Añade los mods elegidos a los servidores marcados. Se salta los que un servidor ya tiene, porque reinstalar reinicia su estado y su orden. Al final dice cuántos añadió, cuántos ya estaban y qué falló.
  - «Añadir mods» en la pestaña del servidor abre esta página con ese servidor ya marcado (`/mods?server=ID`).
  - La lógica de leer las líneas y elegir la coincidencia está en `src/utils/mods.ts`, con test.
- No hace falta `apply_mods_to_server` ni `validate_mod_ids`: `install_mod`, `toggle_mod`, `uninstall_mod` y `update_mod_order` ya reescriben la línea de mods del INI, y el ID se comprueba en el frontend con la misma regla que `install_mod`.
- `ModManager` **no se borra todavía**: pasa a `/tools/mod-manager`, en «Más herramientas» como «Gestor de mods (antiguo)». Tiene lo que la versión nueva no cubre: explorar CurseForge por categorías, ficha del mod con capturas, modpacks, detector de conflictos y watchdog. `ModMapHubModal` sigue porque lo usa `ConfigEditor` (fase 9).
- Verificado: `tsc`, `vite build`, 63 tests y ESLint sin avisos en los archivos nuevos. Probado en el navegador con Tauri simulado: activar, ordenar, quitar (cancelar y aceptar), buscar actualizaciones y actualizar con aviso de 10 min; añadir en masa con coincidencia exacta, parecida, elegida a mano, no encontrada, error de CurseForge, por ID, por enlace y repetida, a tres servidores con mods ya instalados y un fallo. **No se ha probado dentro de Tauri ni contra CurseForge real.**

### Fase 6 hecha (rama `ui-redesign`)

- **Servidor › Tareas** en `/servers/:id/tasks` (`src/pages/ServerTasks.tsx`):
  - «Parar o reiniciar con aviso»: eliges 1, 5, 10, 15 o 30 min. Guarda una rutina manual del servidor («Parada con aviso» o «Reinicio con aviso»: cuenta atrás, guardar mundo, parar o reiniciar) y la ejecuta. La cuenta atrás va en el backend, así que sigue aunque cierres la ventana, y el MCP la ve.
  - Arriba, la rutina en marcha, con su paso y «Cancelar».
  - Lista de rutinas con activar, «Ejecutar ahora», editar y borrar, más «Nueva rutina» y «Desde plantilla».
  - «Planificador antiguo»: solo aparece si el servidor tiene tareas del sistema antiguo o el reinicio automático activo. Deja activarlas y borrarlas, y enlaza al planificador antiguo para lo demás.
- **Tareas** en `/tasks` (`src/pages/Tasks.tsx`), la entrada de la barra lateral: las rutinas de todos los servidores, agrupadas, con lo que está en marcha. Crear rutinas se hace en la pestaña de cada servidor.
- El editor y las plantillas de rutinas siguen en `src/components/scheduler/RoutineDialogs.tsx` (antes `RoutinesPanel.tsx`), con el estilo nuevo. Ahora son un `<dialog>` nativo: el foco entra en el diálogo y Escape lo cierra. Los errores de validación y los del backend salen dentro del diálogo, no en un toast. La lista y la barra de progreso compartidas están en `RoutineList.tsx`.
- El aviso de cómo terminó cada rutina (terminada, falló o cancelada) sale en cualquier pantalla, desde `useServerSync`. Las rutinas ya tienen traducción al español: antes salían en inglés.
- **Fuera la cuenta atrás antigua**: borrados `timedShutdownStore`, `TimedShutdownModal` y `ServerTimedShutdownBanner`. Era un temporizador de React que se perdía al cerrar la app. En `ServerManager`, «Timed Shutdown» y el botón de parar llevan a la pestaña Tareas del servidor. «Immediate Stop» sigue igual.
- `Scheduler` **no se borra todavía**: queda en `/scheduler`, en «Más herramientas» como «Planificador (antiguo)», sin el panel de rutinas. Allí siguen el modo básico y el avanzado, las tareas cron y las recetas.
- Verificado: `tsc`, `vite build`, 64 tests (nuevo: texto del horario) y ESLint sin avisos en los archivos nuevos y cambiados; `Scheduler` y `ServerManager` tienen los mismos errores de lint que antes. Probado en el navegador con Tauri simulado:
  - reinicio con aviso de 15 min (rutina guardada y ejecutada) y progreso por evento;
  - cancelar, activar, borrar con confirmación (cancelar y aceptar) y borrar una tarea antigua;
  - nueva rutina con validación, fallo del backend y reintento, y plantilla de mantenimiento;
  - el diálogo cierra con Escape y la página global muestra lo que está en marcha.

  **No se ha probado dentro de Tauri.**

### Fase 7 hecha (rama `ui-redesign`)

- **Servidor › Backups** en `/servers/:id/backups` (`src/pages/ServerBackups.tsx`):
  - «Hacer backup ahora», eligiendo qué entra: partidas, configuración y mods.
  - «Backups automáticos»: cada 1, 2, 3, 6, 12 o 24 h, solo con el servidor en marcha, y también antes de actualizar o de reiniciar. Son los campos de la política que usa el backend.
  - «Limpieza»: máximo de copias, días y GB. El backend lo aplica después de **cada** backup, aunque los automáticos estén desactivados. Los protegidos nunca se borran. «Limpiar ahora» lo aplica en el momento.
  - «Carpeta»: dónde se guardan los backups, con botón para elegirla.
  - Lista con fecha, tipo, contenido, tamaño y si está comprobado:
    - restaurar, solo con el servidor parado; el backend guarda antes una copia protegida del estado actual, que aparece como «Antes de restaurar»;
    - ver los archivos, comprobar el archivo y ponerle nombre;
    - proteger y borrar; un backup protegido no se puede borrar.
- **Backups** en `/backups` (`src/pages/BackupsOverview.tsx`): una fila por servidor con el último backup, cuántos hay, lo que ocupan y si los automáticos están activos. «Hacer backup de todos» los hace de uno en uno y dice cuáles fallaron.
- Wrappers nuevos en `tauri.ts` para `get/save_backup_policy`, `cleanup_old_backups`, `update_backup_label` y `toggle_backup_protection`. `createBackup` y `restoreBackup` aceptan opciones. Los argumentos nuevos son opcionales y ningún comando cambia.
- Borrados `pages/Backups.tsx` y `components/backups/BackupPolicies.tsx`. Los campos de la política que el backend no usa (subida a la nube, webhook de Discord, compresión) no salen en la pantalla y se guardan como estaban.
- Verificado: `tsc`, `vite build`, 64 tests y ESLint sin avisos en los archivos nuevos y cambiados. Probado en el navegador con Tauri simulado:
  - página global y backup de todos, con un fallo;
  - backup con mods; guardar los automáticos y la limpieza; limpiar ahora;
  - comprobar un archivo bueno y uno dañado; ver archivos; poner nombre; proteger;
  - borrar, cancelando y aceptando;
  - restaurar desactivado con el servidor en marcha, y restaurar con el servidor parado.

  **No se ha probado dentro de Tauri.**

### Fase 8 hecha (rama `ui-redesign`)

- **Nuevo servidor** en `/servers/new` (`src/pages/NewServer.tsx`), en cuatro pasos:
  1. Mapa: oficiales, de mods, u otro escribiendo su nombre de servidor (por ejemplo `Dragontopia_WP`). Los mapas de mods añaden sus argumentos de arranque, como antes.
  2. Nombre y carpeta: nombre, jugadores máximos, carpeta padre y carpeta del servidor, contraseñas, PvE y juego cruzado. Avisa si el nombre de carpeta no vale en Windows o si otro servidor ya usa esa carpeta.
  3. Puertos: propone puertos libres al llegar al paso. Se pueden copiar los de otro servidor. Si alguno coincide con otro servidor, dice con cuál y que no pueden estar encendidos a la vez.
  4. Instalar: resumen y espacio libre en la unidad, con aviso por debajo de 65 GB.
  
  Al instalar, la página muestra el progreso y la salida de SteamCMD. Permite cancelar (borrando o no lo descargado) y, al terminar, abrir el servidor. Se puede salir de la página: el progreso sigue en el centro de instalación de la esquina, y «Ver logs» vuelve a `/servers/new?path=…`.
- **Importar un servidor** en `/servers/import` (`src/pages/ImportServer.tsx`): carpeta, lectura automática con `preview_import_settings` (mapa, jugadores, puertos, mods, clúster, partida guardada y avisos), nombre e importar. No deja importar si la carpeta ya es de otro servidor o si es el juego y no un servidor dedicado.
- El «+» del menú lateral lleva a `/servers/new`. Sin servidores, la app abre esa página en vez de `/servers`. Las pantallas antiguas que abrían el diálogo (plantillas de `ServerManager`, centro de instalación) siguen llamando a `setDraftOpen` y `setViewingPath`; `AppLayout` las redirige a la página nueva y la plantilla rellena el formulario.
- Los puertos compartidos se calculan en el frontend (`serversUsingPorts` en `portAllocator.ts`, con test) en vez de con `check_port_conflicts`, que pide un servidor ya creado.
- Borrados `InstallServerDialog` (1752 líneas) e `ImportServerDialog`. `ImportNonDedicatedDialog` (convertir una partida de un jugador en servidor) se queda en `ServerManager` hasta la fase 10.
- Traducciones `newServer.*` e `importView.*`, y las de `installStore.*` en español, que faltaban.
- Verificado: `tsc`, `vite build`, 66 tests y ESLint sin avisos en los archivos nuevos y cambiados. Probado en el navegador con Tauri simulado:
  - los cuatro pasos, con mapa por nombre, carpeta ocupada, puertos libres y copiados de otro servidor;
  - instalar con progreso, salida y final; cancelar;
  - importar con lectura, puertos compartidos e ir al servidor;
  - plantillas y «Ver logs» desde las pantallas antiguas.

  **No se ha probado dentro de Tauri ni con una instalación real.**

### Fase 9 hecha (rama `ui-redesign`)

- **Servidor › Config** en `/servers/:id/config` (`src/pages/ServerConfig.tsx`), en tres bloques:
  - «Servidor»: nombre en la lista, mapa, jugadores máximos, puertos, contraseñas y argumentos de arranque. Son los datos que guarda el gestor; se envían con `update_server_settings` (solo los cambiados), que también los escribe en `GameUserSettings.ini` y abre el cortafuegos si cambian los puertos. Avisa si los puertos coinciden con otro servidor.
  - «Ajustes de juego»: 34 ajustes frecuentes en seis grupos (ritmo, cría, daño, reglas, mundo y límites, mensaje del día), leídos de `GameUserSettings.ini` y `Game.ini`. Un campo vacío muestra el valor por defecto de ARK. Al guardar se envían solo las claves cambiadas con `save_config` sin sobrescribir, y el backend las mezcla con el archivo.
  - «Archivos INI»: `GameUserSettings.ini`, `Game.ini` y `Engine.ini` en bruto, con la lista de líneas añadidas y quitadas por sección antes de guardar (`src/utils/iniDiff.ts`, con test). Guardar y restaurar hacen antes una copia con `backup_config`. Tras guardar o restaurar `GameUserSettings.ini` se llama a `sync_server_from_ini` para que el gestor recoja nombre, mapa, contraseñas y puertos del archivo.
  - «Copias anteriores»: las de `list_config_backups`, con fecha y botón de restaurar. Con el servidor encendido restaurar está desactivado, porque ARK reescribe sus INI al pararse; guardar sí se permite, porque el backend guarda una copia y la reaplica antes del siguiente arranque (se explica en un aviso).
- El resto del esquema (estadísticas por nivel, botín, spawns, engramas…) sigue en el editor completo de `/config` («Más herramientas»), enlazado desde la pestaña. `ConfigEditor` y `components/config/*` se deciden en la fase 10.
- Wrappers nuevos en `tauri.ts`: `backupConfig`, `listConfigBackups` y `restoreConfig`. Ningún comando cambia.
- Traducciones `configView.*`.
- Limitación conocida: si el servidor tiene activo un perfil de evento (`AdvancedConfigDashboard`), el backend vuelve a escribir sus multiplicadores de recolección y estructuras al regenerar los INI.
- Verificado: `tsc`, `vite build`, 68 tests y ESLint sin avisos en los archivos nuevos y cambiados. Probado en el navegador con Tauri simulado:
  - lectura de valores, booleanos con su valor por defecto y mensaje de varias líneas;
  - guardar ajustes de juego en los dos archivos, con solo las claves cambiadas;
  - guardar el bloque «Servidor» con solo lo cambiado y aviso de puertos compartidos;
  - editar en bruto, ver los cambios, guardar con copia previa y sincronizar;
  - restaurar una copia; aviso y restaurar desactivado con el servidor encendido.

  **No se ha probado dentro de Tauri.**

**Regla de todas las fases:** no se modifica ningún comando Tauri existente (nombre, argumentos ni retorno). El MCP (`mcp/server.mjs`) y la API local (`127.0.0.1:30200`) dependen de ellos. Las mejoras de backend que aparecen aquí son opcionales, solo añaden comandos y se deciden aparte.

### Fase 10 hecha (rama `ui-redesign`)

- **Página del servidor** (`src/components/server/ServerManage.tsx`):
  - Menú «Más» en la cabecera (popover nativo): «Hacer una copia» (`clone_server`), «Mover carpeta…» (`move_server` a la carpeta elegida, con el mismo nombre de carpeta) y «Borrar servidor…» (`delete_server` con archivos, y después `clear_mod_cache`). La confirmación de borrar dice cuántos jugadores y tribus tiene el mundo y que el backend lo copia antes a `C:\ASA_Backups\safety_net`. Mover y borrar solo se permiten con el servidor parado.
  - Panel «Automatización» en el resumen: arrancar al abrir el gestor (`toggle_automation` con `auto_start`), actualizar cuando ARK saque versión (`set_auto_update`) y actualizar antes de cada arranque (`set_update_on_start`). `auto_stop` e `intelligent_mode` se quedan fuera de la UI.
- **Mods › Explorar CurseForge** (`src/components/mods/ModBrowser.tsx`), nueva pestaña por defecto de `/mods` junto a «Añadir una lista»:
  - búsqueda por nombre o ID, categoría (`get_mod_categories`), orden (populares, descargas, actualizados, destacados, nombre) y páginas de 20;
  - cada tarjeta dice en qué servidores elegidos está ya el mod y lo añade a los que faltan (`install_mod`);
  - el detalle (`<dialog>` modal) muestra autor, descargas, fecha, capturas (`get_mod_screenshots`) y la descripción (`get_mod_description`).
  - La descripción de CurseForge se limpia con el Sanitizer nativo (`setHTML` con lista de etiquetas permitida: texto, listas, tablas, enlaces e imágenes; sin estilos, scripts ni iframes). Sin Sanitizer se muestra solo el texto. Los enlaces se abren en el navegador del sistema. El `ModManager` antiguo metía ese HTML sin limpiar.
- **Ajustes** reconstruidos (`src/pages/Settings.tsx`), en una sola página:
  - claves de CurseForge (con «Comprobar», `verify_curseforge_key`) y de Steam; carpeta de configuración y de SteamCMD;
  - arranque: servidores al abrir la app y espera, abrir con Windows, minimizada, como administrador (Programador de tareas) y qué hace el botón de cerrar;
  - reinicios tras caída (máximo y ventana en minutos);
  - estos valores se guardan juntos con una barra «Guardar / Descartar» que aparece al cambiar algo, y avisa antes de salir con cambios. Al guardar se sincronizan `set_startup_shortcut` y `set_startup_task_scheduler` como antes;
  - idioma, actualizaciones de la app (buscar ahora, automático, canal), cortafuegos por servidor (`get_all_servers_firewall_status`, abrir o quitar reglas) y solución de problemas (`run_diagnostics`, instalar SteamCMD, abrir la carpeta de registros). Esto se aplica al momento.
  - Fuera: historial de versiones y vuelta atrás, desinstalar, reglas manuales de cortafuegos y `startup_timeout` (no tenía campo).
- **Tareas:** el bloque del planificador antiguo ya no enlaza a `/scheduler`; tiene un botón «Desactivar» para el reinicio automático o el mantenimiento diario antiguo (`save_scheduler_settings` con `mode: disabled`).
- **Borrado:**
  - páginas `ServerManager`, `ModManager`, `ConfigEditor`, `RconConsole`, `Scheduler`, `PluginManager` y `ChatTranslator`, con sus rutas y entradas de «Más herramientas». `/servers` redirige a `/`;
  - todo lo que solo usaban ellas: `components/config/*`, `ModMapHubModal`, `AdvancedConfigDashboard`, `AntiCheatDashboard`, `ImportNonDedicatedDialog`, `CrashDoctorModal`, `ExportProfileModal`, `ServerPresetModal`, `presetService`, `rconStore`, `chatTranslatorStore`, `modOrganizationStore`, `serverOrganizationStore` y otros, más tres componentes que ya estaban huérfanos y dependían de ese store. En total se borran 74 archivos, 4 de ellos tests del código borrado;
  - los componentes de los Ajustes antiguos, `AppearanceSettings`, `themeStore`, el script de tema de `index.html` (la app queda fija en el tema oscuro base) y las reglas CSS de los otros 9 temas; `DonationAlert`;
  - wrappers de `tauri.ts`, tipos y utilidades que ya no usa nadie (los comandos Rust siguen igual);
  - 41 bloques de traducción que solo usaban las pantallas borradas, en los 15 idiomas (≈ 33 000 líneas).
- `ServerConfig` ya no enlaza al editor completo; `configMappings` se queda porque `parseIniContent` lo usa la pestaña Config.
- Traducciones nuevas: `serverManage.*`, `modBrowser.*`, `settingsView.*` y algunas de `modsView` y `tasksView`.
- Verificado: `tsc`, `vite build`, 48 tests (los 20 que faltan eran de código borrado; la suite del MCP falla como antes porque falta `@modelcontextprotocol/sdk` en el worktree) y ESLint sin errores nuevos. Probado en el navegador con Tauri simulado: menú «Más» (copiar, mover y borrar con sus confirmaciones, desactivado con el servidor encendido), automatización, explorador (búsqueda, categoría, páginas, añadir, ya instalado, detalle y limpieza del HTML), Ajustes (guardar, descartar, aviso al salir, comprobar clave, cortafuegos, diagnóstico) y «Desactivar» del planificador antiguo.

  **No se ha probado dentro de Tauri.**

## 1. Inventario

Tamaño actual del frontend (archivos `.ts`/`.tsx`, sin tests):

| Zona | Archivos | Líneas |
|---|---|---|
| `src/pages/` (ASA) | 24 | 32 615 |
| `src/components/` | 105 | 30 595 |
| `src/ase/` (copia para ASE) | 43 | 30 977 |

Método: un script cruza cada archivo con [`docs/local-api/commands.json`](../local-api/commands.json). Cuenta los `invoke` directos, los wrappers de `src/utils/tauri.ts` y similares, y los stores, hooks y servicios que importa. Es una heurística: puede colar algún comando de más, pero no se deja ninguno. En las tablas se omiten los 5 comandos que casi todas las páginas heredan de `serverStore`: `get_all_servers`, `get_server_version`, `get_latest_server_version`, `check_server_reachability` y `update_server_status_in_db`. `org:` es el prefijo del plugin `plugin:server-org|`.

### 1.1 Páginas ASA (`src/pages/`)

| Pantalla | Ruta | Qué hace | Líneas | Comandos Tauri |
|---|---|---|---|---|
| `ServerManager.tsx` | `/servers` | Lista de servidores con tarjetas y acciones: arrancar, parar, reiniciar, actualizar, clonar, mover, borrar, consola, carpetas y acciones en masa | 3586 | start_server, start_server_no_mods, stop_server, restart_server, update_server, install_server, delete_server, clone_server, move_server, transfer_settings, extract_save_data, check_server_has_saves, check_port_conflicts, create_firewall_rules, get_server_logs, show_server_console, open_in_explorer, sync_server_from_ini, set_auto_update, set_update_on_start, get_all_servers_update_settings, toggle_automation, set_server_startup_config, get_server_visibility_status, hardcore_retry_mods, clear_mod_cache, repair_steamcmd, select_folder, org:archive/restore/customization |
| `ConfigEditor.tsx` | `/config` | Editor de `GameUserSettings.ini` y `Game.ini` con formularios (tasas, stats, loot, spawns…) y modo INI en bruto | 3312 | read_config, save_config, update_server_settings, get_official_maps, sync_official_maps, get_installed_mods, install_mod, install_server, create_firewall_rules, get_setting |
| `ModManager.tsx` | `/mods` | Búsqueda en CurseForge, mods instalados, orden de carga, importar por IDs en masa, modpacks, actualizaciones y watchdog | 2945 | search_mods, get_mod_categories, get_mod_description, get_mod_screenshots, install_mod, uninstall_mod, toggle_mod, toggle_all_mods, update_mod_order, apply_mods_to_server, copy_mods_to_server, generate_mod_config, get_mod_install_instructions, check_mod_conflicts, check_server_mod_updates, export_modpack, import_modpack, get_watchdog_config, set_watchdog_config, update_server_settings, create_firewall_rules |
| `RconConsole.tsx` | `/rcon` | Consola RCON, jugadores (kick/ban), broadcast, guardar mundo, comandos al clúster, stream de log | 2852 | rcon_connect, rcon_disconnect, rcon_is_connected, rcon_send_command, rcon_get_players, rcon_resolve_player_ids, rcon_broadcast, rcon_kick_player, rcon_ban_player, rcon_save_world, rcon_validate_save, rcon_execute_cluster_command, start_log_stream, stop_log_stream, create_backup, start_server, stop_server, update_server |
| `DiscordHub.tsx` | `/discord`, `/tools/discord` | Bot y puente de Discord (ASA y ASE): configuración, auditoría, vinculación de jugadores | 2476 | get/save_discord_bridge_config, start/stop_discord_bridge, test_discord_bridge_connection, get_discord_audit_logs, … (≈26, incluye comandos ASE) |
| `Settings.tsx` | `/settings` | Ajustes de la app: rutas, SteamCMD, arranque con Windows, CurseForge, IA, logs, rollback, desinstalar | 1958 | get_setting, set_setting, verify_curseforge_key, get_steamcmd_dir, get_app_logs_dir, set_startup_shortcut, set_startup_task_scheduler, rollback_to_version, uninstall_application, lmstudio_list_models, select_folder, open_in_explorer, read_file_content |
| `DiscordBot.tsx` | (sin ruta) | Versión anterior de la página de Discord; no está en `App.tsx` | 1797 | ≈20 comandos de Discord |
| `Scheduler.tsx` | `/scheduler` | Tareas programadas (reinicio, backup, update, RCON) y ajustes del planificador; incluye `RoutinesPanel` | 1663 | get_scheduled_tasks, create_scheduled_task, toggle_scheduled_task, delete_scheduled_task, get_scheduler_settings, save_scheduler_settings (+ rutinas vía `RoutinesPanel`) |
| `Dashboard.tsx` | `/dashboard` | Resumen: CPU/RAM/disco global, servidores, jugadores, auto-arranque | 1398 | get_system_info, get_player_counts, start/stop/restart_server, clone_server, move_server, transfer_settings, extract_save_data, open_in_explorer, get/set_auto_start_config, set_startup_shortcut, set_startup_task_scheduler, check_is_admin, org:* |
| `tools/ServerOrganization.tsx` | `/tools/organization` | Carpetas, etiquetas, colores y archivo de servidores | 1294 | 16 comandos `org:*` |
| `AIAssistant.tsx` | `/tools/ai` | Chat con IA que ejecuta acciones sobre los servidores | 1280 | ai_chat y ≈25 comandos de servidor, backup y RCON |
| `tools/AdvancedPage.tsx` | `/tools/advanced` | Parámetros de arranque, prioridad de proceso, modo eco, liberar memoria | 1045 | update_server_settings, set_process_priority, toggle_eco_mode, optimize_memory, toggle_mod, install_mod, restart_server |
| `Backups.tsx` | `/backups` | Lista, crea, restaura, verifica y borra backups; políticas de retención | 919 | create_backup, get_backups, restore_backup, delete_backup, verify_backup, get_backup_contents, cleanup_old_backups, get/save_backup_policy |
| `PluginManager.tsx` | `/tools/plugins` | Plugins de AsaApi | 865 | scan_plugins, toggle_plugin, install_asa_api, import_plugin_archive, uninstall_plugin, … |
| `ClusterManager.tsx` | `/clusters` | Clústeres: crear, asignar servidores, arrancar/parar/reiniciar el clúster | 863 | get_clusters, create_cluster, delete_cluster, add/remove_server_to/from_cluster, start/stop/restart_cluster, scan_existing_clusters, validate_cluster_configuration |
| `LogsConsole.tsx` | `/logs` | Visor de logs del servidor con envío de comandos | 821 | get_server_logs, rcon_send_command |
| `Hardware.tsx` | `/hardware` | Afinidad de CPU por servidor | 768 | get_cpu_topology, get/save_hardware_allocation |
| `tools/ChatTranslator.tsx` | `/tools/chat-translator` | Plugin traductor del chat | 721 | 12 comandos `translator` |
| `DiscordControlPanel.tsx` | `/tools/discord-control` | Panel de control remoto vía Discord | 600 | get_cluster_servers_health, get_active_players, … |
| `FileManager.tsx` | `/tools/files` | Explorador de archivos con edición de texto | 555 | read_directory, read/write_file_content, create_directory, rename_item, delete_item, get_disks, get_parent_directory, open_in_explorer |
| `Wiki.tsx` | `/wiki` | Base de conocimiento local en markdown | 358 | read_directory, read_file_content |
| `tools/TribeLogViewer.tsx` | `/tools/tribe-logs` | Visor de logs de tribu | 283 | get_tribe_logs |
| `tools/UPnPPanel.tsx` | `/tools/upnp` | Abrir puertos por UPnP | 256 | discover_upnp_gateway, forward_server_ports, remove_server_port_forwards |

### 1.2 Componentes grandes (`src/components/`, ≥ 400 líneas)

| Componente | Líneas | Comandos destacados |
|---|---|---|
| `server/InstallServerDialog.tsx` | 1753 | install_server, cancel_installation, get_install_system_specs, get_official_maps, repair_steamcmd, clear_steamcmd_cache, create_firewall_rules |
| `presets/ServerPresetModal.tsx` | 1164 | read_config, save_config, install_mod, create_backup (+ comandos ASE) |
| `settings/AppearanceSettings.tsx` | 887 | get/set_setting (10 temas y editor de tema personalizado) |
| `UpdateChecker.tsx` | 832 | Actualización de la app; mezcla comandos ASE |
| `cluster/CrossChatConfigDialog.tsx` | 795 | Chat entre servidores (MySQL, plugin, mod LACC) |
| `backups/BackupPolicies.tsx` | 743 | get/save_backup_policy, create_backup |
| `scheduler/RoutinesPanel.tsx` | 725 | get_routines, save_routine, delete_routine, set_routine_enabled, run_routine_now, cancel_routine, get_running_routines |
| `cluster/VisualClusterBuilder.tsx` | 710 | get_cluster_servers_health |
| `modals/ModMapHubModal.tsx` | 698 | search_mods, install_mod |
| `server/ExportProfileModal.tsx` | 655 | — |
| `layout/TopBar.tsx` | 642 | set_setting (+ comandos ASE) |
| `server/InGameAdminModal.tsx` | 635 | — (genera comandos de admin) |
| `cluster/DiscordBridgeSettings.tsx` | 606 | Discord |
| `settings/FirewallSettings.tsx` | 605 | 10 comandos de firewall |
| `layout/Sidebar.tsx` | 600 | Navegación ASA y ASE |
| `mods/ModOrganizationBar.tsx` | 553 | get_mod_categories |
| `server/EnhancedServerCard.tsx` | 548 | org:* |
| `config/PlatformSelector.tsx` | 533 | update_server_settings, create_firewall_rules |
| `server/CrashDoctorModal.tsx` | 489 | diagnose_server_crash, repair_and_recover_server |
| `server/AntiCheatDashboard.tsx` | 473 | get/save_anti_cheat_config, get_anti_cheat_logs, sync_banlist |
| `server/ServerStatusBar.tsx` | 462 | get_server_visibility_status |
| `server/EnhancedDashboard.tsx` | 450 | org:* |
| `server/AdvancedConfigDashboard.tsx` | 419 | Perfiles de evento y política de transferencias |
| `mods/PushModUpdatesModal.tsx` | 401 | push_mod_updates, restart_server |

Otros componentes: `config/` (11 editores de INI: stats, loot, engramas, crafteo, spawns…, 3434 líneas), `settings/` (14 archivos), `ai/` (9 archivos, copiloto), `ui/` (9 componentes base sueltos; no hay un sistema de componentes real).

### 1.3 Copia ASE (`src/ase/`)

22 páginas (19 848 líneas), 13 componentes, 3 stores y datos propios. Las más grandes: `ASEConfigEditor` (3282), `ASERconConsole` (2484), `ASEModManager` (2403), `ASEServerManager` (1484), `ASEServerOrganization` (1302), `ASEScheduler` (1115), `ASEPlayerManager` (1008), `ASEAIAssistant` (993) y `ASEDashboard` (940).

Fuera de `src/ase/` hay 11 archivos que importan de ella: `App.tsx`, `AppLayout`, `Sidebar`, `TopBar`, `CloseAppModal`, `ImportServerDialog`, `ServerOverviewModal`, `UpdateChecker`, `DiscordHub`, `DinoSpawnEditor`, `presetService` y `timedShutdownStore`. Si se elimina, hay que cortar estas importaciones.

### 1.4 Comandos sin usar en la UI

44 de los 423 comandos no se invocan desde ningún archivo de `src/`. Algunos interesan para el rediseño:

- RCON: `rcon_unban_player`, `rcon_message_player`, `rcon_set_time`, `rcon_destroy_wild_dinos`.
- Salud por proceso: `get_server_health`, `get_all_server_health`, `set_auto_restart`.
- Backups: `update_backup_label`, `update_backup_notes`, `toggle_backup_protection`.
- Configuración: `list_config_backups`, `restore_config`, `backup_all_configs`, `preview_game_user_settings`, `preview_game_ini`, `generate_startup_command`, `get_default_config`.
- Mods: `verify_mod_integrity`.

## 2. Objetivos del usuario frente al backend

Leyenda: ✅ lo cubre el backend · 🟡 cubierto con matices · ❌ falta.

| Objetivo | Estado | Comandos | Qué falta o qué ojo tener |
|---|---|---|---|
| Gestión de servidores | ✅ | `get_all_servers`, `start_server`, `stop_server`, `restart_server`, `start_servers_staggered`, `update_server_settings`, `clone_server`, `move_server`, `delete_server` | «Arrancar todos» hoy es un bucle en React con 500 ms entre servidores. El backend ya tiene `start_servers_staggered`: la nueva UI debe usarlo. |
| Acceso rápido a archivos | 🟡 | `open_in_explorer(path)`, `read_directory`, `read_file_content`, `write_file_content` | Solo se abre `installPath`. Las rutas de Config, Logs y SavedArks se pueden construir en el frontend a partir de `installPath` (`ShooterGame\Saved\…`) sin tocar el backend. |
| Estado por servidor | ✅ | `get_all_servers` (campo `status`), evento `server-status-change`, `get_player_counts`, `get_server_visibility_status` | El MCP no recibe eventos: tiene que consultar `get_all_servers` periódicamente. |
| Consumo de recursos por servidor | 🟡 | Global: `get_system_info` (CPU, RAM y disco del PC). Por proceso: `get_server_health` / `get_all_server_health` (guardian: `memoryMb`, `cpuPercent`, `isAlive`, `crashCount`) | La métrica por proceso existe, pero la UI no la usa. Dos matices: (1) solo cubre los PID que ha registrado el guardian, es decir, los servidores arrancados por la app o recuperados al iniciarla; (2) cada llamada crea un `System::new()` y refresca una sola vez, así que con `sysinfo` el `cpuPercent` probablemente sale siempre 0; la memoria sí es fiable. No lo he podido comprobar porque la app no estaba abierta. Arreglar la CPU es un cambio de backend: opcional y aparte. No hay histórico: las gráficas se construirían en el frontend con muestreo. |
| Comandos RCON | ✅ | `rcon_send_command`, `rcon_get_players`, `rcon_broadcast`, `rcon_kick_player`, `rcon_ban_player`, `rcon_unban_player`, `rcon_message_player`, `rcon_save_world`, `rcon_execute_cluster_command` | Los mensajes de aviso antes de un dino wipe o un guardado se guardan en `localStorage` (`rcon_*_broadcast_*`). El MCP no los ve. |
| Planificación de reinicios, encendidos y apagados | ✅ | `scheduler` (7: tareas cron con aviso previo) y `routines` (7: secuencias de pasos `broadcast`, `countdown`, `wait`, `rcon`, `saveWorld`, `stop`, `start`, `restart`, `backup`, `updateServer`, `setConfig`, `destroyWildDinos`). Ambos se ejecutan en Rust | Hay dos sistemas que se solapan, más un tercero: el «apagado con cuenta atrás» (`timedShutdownStore`) vive solo en React y el MCP no puede usarlo. Propuesta: en la UI, unificar todo en **rutinas**. Una rutina `@manual` con `countdown` + `saveWorld` + `stop` y `run_routine_now` sustituye la cuenta atrás. |
| Backups | ✅ | 12 comandos `backup` (crear, listar, restaurar, verificar, contenido, limpieza, política, etiqueta, notas, protección) | — |
| Creación de servidores | 🟡 | `install_server`, `import_server`, `preview_import_settings`, `cancel_installation`, `check_port_conflicts`, evento `install-progress` | La asignación de puertos libres (`utils/portAllocator.ts`) vive solo en React. El MCP tiene que elegir los puertos y validarlos con `check_port_conflicts`. |
| Actualizar el juego | ✅ | `update_server`, `get_server_version`, `get_latest_server_version`, `set_auto_update`, `set_update_on_start` | «Actualizar todos los desactualizados» compara versiones en React (`isServerOutdated`) y lanza `update_server` en paralelo. El MCP puede hacer lo mismo. El historial de actualizaciones está en `localStorage`. |
| Actualizar configuraciones | 🟡 | `read_config`, `save_config`, `update_server_settings`, `sync_server_from_ini`, `restore_config`, `list_config_backups` | Los formularios del editor (stats, loot, spawns…) parsean y generan el INI en React (`components/config/*`, `services/presetService.ts`). El MCP solo puede leer y escribir el INI en bruto. Basta para un agente, pero los presets no se pueden usar fuera de la UI. |
| Actualizar mods | ✅ | `check_server_mod_updates`, `push_mod_updates` (con reinicio y aviso) | — |
| Mods: buscar en masa por nombre y obtener IDs | ❌ | `search_mods(query, …)` hace una búsqueda en CurseForge por llamada y devuelve una página de resultados | No hay resolución en masa de nombre a ID. Se puede hacer en el frontend: por cada nombre, `search_mods` y quedarse con la coincidencia exacta o pedir que se elija una. El MCP puede hacer el mismo bucle. Un comando `resolve_mod_names` es opcional (aditivo). |
| Mods: añadir por ID | ✅ | `install_mod(serverId, modInfo)` acepta un ID «en bruto» y completa nombre y miniatura desde CurseForge | — |
| Mods: añadir en masa | 🟡 | `validate_mod_ids` solo comprueba el formato (numérico, sin duplicados), no que el mod exista; la instalación en masa es un bucle de `install_mod` en React | Funciona tal cual. Para varios servidores: bucle por servidor, o `copy_mods_to_server` desde uno de referencia. `apply_mods_to_server` regenera la línea de mods. |
| MCP que haga todo lo que hace la app | 🟡 | `invoke` genérico + `search_commands` cubren los 423 comandos | Ver 2.1. |

### 2.1 Lógica que solo existe en React (el MCP no la alcanza)

| Lógica | Dónde | Alternativa para el MCP |
|---|---|---|
| Apagado con cuenta atrás | `stores/timedShutdownStore.ts` (`setInterval`, broadcast, SaveWorld, stop) | Rutinas (`save_routine` + `run_routine_now`) |
| Arrancar todos | `ServerManager.handleStartAll` | `start_servers_staggered` |
| Actualizar todos los desactualizados | `serverStore.isServerOutdated` + bucle | Comparar `get_server_version` con `get_latest_server_version` |
| Puertos libres para un servidor nuevo | `utils/portAllocator.ts` | Elegir puertos y validar con `check_port_conflicts` |
| Comprobación de puertos antes de arrancar | `ServerManager.checkPortsBeforeStart` | `check_port_conflicts` |
| Editores de INI por formulario y presets | `components/config/*`, `services/presetService.ts`, `data/presets.ts` | `read_config` / `save_config` en bruto |
| Importación de mods en masa | `ModManager.handleBulkImportMods` | Bucle de `install_mod` |
| Avisos de dino wipe y guardado | `RconConsole` (`localStorage`) | Pasarlos como argumento de `rcon_broadcast` |
| Historial de actualizaciones | `utils/updateHistory.ts` (`localStorage`) | No existe |
| IA, watchdog de IA, notificaciones de crash con diagnóstico | `utils/ai*`, `stores/crashNotificationStore.ts` | `get_crash_log`, `diagnose_server_crash` |
| Orden y vista de la lista de servidores | `localStorage` | No aplica (solo UI) |

**Requisito para no romper el MCP.** La API local no llama a Rust directamente: inyecta con `window.eval` un script que usa `window.__TAURI__.core.invoke` en la ventana principal (`src-tauri/src/services/local_api.rs`). Durante el rediseño hay que mantener `withGlobalTauri` activado, la etiqueta de la ventana principal y la app viva en la bandeja. No depende de ningún archivo de `src/`, así que reescribir la UI no le afecta.

## 3. Propuesta

### 3.1 Navegación y pantallas

Hoy la app está organizada por herramienta: cada página tiene su propio selector de servidor y repite la carga de versiones. Son 23 rutas ASA, otras 22 de ASE y un grupo «Tools» con 10 entradas. Para 5 servidores de un mismo clúster tiene más sentido organizarla **por servidor**: el servidor es el objeto y las herramientas son pestañas dentro de él.

```
┌──────────────┬──────────────────────────────────────────────────────────┐
│ Sabidu       │  The Island                      ● En marcha  12/70      │
│              │  [Reiniciar] [Parar] [Actualizar] [Carpeta ▾]   v.52.1   │
│ Clúster      │ ──────────────────────────────────────────────────────── │
│ Mods         │  Resumen │ Consola │ Mods │ Config │ Backups │ Tareas     │
│ Tareas       │ ──────────────────────────────────────────────────────── │
│ Backups      │                                                          │
│              │   (contenido de la pestaña)                              │
│ SERVIDORES   │                                                          │
│ ● The Island │                                                          │
│ ● Scorched   │                                                          │
│ ○ Ragnarok   │                                                          │
│ ● Center     │                                                          │
│ ◐ Aberration │                                                          │
│   + Nuevo    │                                                          │
│              │                                                          │
│ Ajustes      │                                                          │
└──────────────┴──────────────────────────────────────────────────────────┘
```

| Ruta | Pantalla | Sustituye a |
|---|---|---|
| `/` | **Clúster**: tabla de los 5 servidores (estado, jugadores, versión, RAM, CPU), recursos del PC y acciones en masa (arrancar con escalonado, parar, actualizar desactualizados, guardar mundo) | Dashboard, ServerManager (lista), ClusterManager |
| `/servers/:id` | **Servidor › Resumen**: estado, recursos del proceso, puertos, mapa, jugadores conectados, accesos a carpetas (Instalación, Config, Logs, SavedArks) | ServerManager (tarjeta), ServerOverviewModal |
| `/servers/:id/console` | **Servidor › Consola**: log en vivo + entrada RCON + jugadores (kick, ban, mensaje) + comandos frecuentes | RconConsole, LogsConsole |
| `/servers/:id/mods` | **Servidor › Mods**: instalados, orden, activar o desactivar, actualizaciones | ModManager (parte instalada) |
| `/servers/:id/config` | **Servidor › Config**: ajustes clave por formulario + INI en bruto con diff y copias de seguridad de config | ConfigEditor, AdvancedPage |
| `/servers/:id/backups` | **Servidor › Backups** | Backups (filtrado) |
| `/servers/:id/tasks` | **Servidor › Tareas**: rutinas y tareas programadas del servidor | Scheduler (filtrado), TimedShutdown |
| `/mods` | **Mods (global)**: búsqueda en masa por nombre → IDs, pegar IDs, añadir a uno o varios servidores | ModManager (búsqueda, importación en masa), ModMapHubModal |
| `/tasks` | **Tareas (global)**: calendario o lista de todas las rutinas y tareas | Scheduler |
| `/backups` | **Backups (global)**: todos los servidores y políticas | Backups, BackupPolicies |
| `/servers/new` | **Crear o importar servidor**: asistente en pasos | InstallServerDialog, ImportServerDialog |
| `/settings` | **Ajustes** | Settings y subpaneles |

Lo que no está en esta tabla queda pendiente de decidir (sección 3.3).

### 3.2 Sistema visual

Asunto: una consola de operaciones para una persona que gestiona 5 servidores de ARK desde Windows, normalmente con el juego abierto o el escritorio lleno de ventanas. La pantalla tiene que responder de un vistazo a «¿está todo en marcha?» y permitir actuar en dos clics. Hoy hay 10 temas de tipo cristal, con brillos y animaciones de entrada (`framer-motion`); la propuesta es lo contrario: una sola paleta sólida y densa.

Propongo tres direcciones. **La elección es tuya.**

**A. Ámbar (recomendada).** Fondo grafito cálido, con el ámbar como acento (el ámbar del ADN de ARK). Los estados usan colores de la naturaleza del juego, no los semáforos de cualquier panel SaaS.

| Token | Valor | Uso |
|---|---|---|
| `bg` | `#17181A` | Fondo de la app |
| `surface` | `#202124` | Paneles y tablas |
| `raised` | `#2A2B2F` | Menús, diálogos, fila seleccionada |
| `line` | `#34363B` | Bordes y separadores |
| `text` | `#E9E6E1` | Texto principal |
| `text-dim` | `#9C9890` | Texto secundario |
| `accent` | `#E3A33B` | Acción principal, foco, selección |
| `state-running` | `#7DB46C` | En marcha (musgo) |
| `state-busy` | `#E3A33B` | Arrancando o actualizando (ámbar, con animación de pulso) |
| `state-stopped` | `#6E6B66` | Parado (piedra) |
| `state-error` | `#D0563B` | Caído o error (óxido) |

**B. Tek.** Azul petróleo frío con acento cian, la tecnología Tek del juego. Es la más continuista con el tema actual «Aurora».

**C. Claro.** Fondo papel, tinta casi negra y acento verde musgo. Para usarla de día; se puede añadir después como segundo modo si eliges A o B.

Comunes a las tres:

- **Tipografía:** Segoe UI Variable para la interfaz y Cascadia Mono solo para la consola, los logs y el INI. Las dos vienen con Windows 11: cero dependencias y renderizado nativo. Cifras tabulares (`font-variant-numeric: tabular-nums`) en tablas y métricas. Escala de escritorio densa: 12 / 13 / **14 (cuerpo)** / 16 / 20 / 24. Sin mayúsculas en etiquetas.
- **Forma:** radio de 4 px en controles y 8 px en paneles, para marcar la jerarquía. Sin sombras dentro de la ventana; solo los diálogos flotan. Bordes de 1 px en `line`.
- **Densidad:** rejilla de 4 px. Filas de tabla de 36 px. La lista de servidores de la barra lateral siempre visible, con un punto de estado y la RAM.
- **Movimiento:** solo el pulso del estado «arrancando o actualizando» y las transiciones que responden a una acción (abrir un diálogo o un desplegable). Se respeta `prefers-reduced-motion`.
- **Lo memorable:** el punto de estado de cada servidor y la columna de servidores. Todo lo demás, sobrio.

**Implementación de los tokens:** variables CSS en `src/styles/globals.css` (un solo bloque `:root`; el modo claro, si llega, en un selector propio) mapeadas en `tailwind.config.js` como `canvas`, `surface`, `raised`, `line`, `ink`, `ink-dim`, `accent` y `state-*` (ver «Fase 1 hecha»). Se eliminan `primary`, `dark` y `theme.*` cuando ya no los use ninguna pantalla.

**Componentes base** (`src/ui/`, uno por archivo, sin librerías nuevas; se mantienen `lucide-react`, `clsx` y `tailwind-merge`):

| Componente | Notas |
|---|---|
| `Button` | Variantes `primary`, `secondary`, `ghost` y `danger`; estado `loading` |
| `IconButton` | Con `aria-label` obligatorio |
| `Input`, `Select`, `Switch`, `NumberField` | Nativos con estilo (`<select>`, `<input type="checkbox" role="switch">`) |
| `Tabs` | Las pestañas del servidor, enlazadas a la ruta |
| `Table` | Densa, con ordenación y selección múltiple para acciones en masa |
| `StatusDot` / `StatusLabel` | Los 4 estados |
| `Meter` | Barra de CPU y RAM con valor numérico |
| `Panel` | Contenedor con título opcional |
| `Dialog` / `ConfirmDialog` | Sobre `<dialog>` nativo. Lo destructivo exige confirmación y nombra lo que se borra |
| `Console` | Log de solo lectura con autodesplazamiento + entrada de comando con historial |
| `EmptyState` | Explica qué hacer |
| Toasts | Se sigue con `react-hot-toast`, ya instalado |

### 3.3 Qué se elimina (**decisión tuya**)

No elimino nada sin tu visto bueno. En todos los casos se borra solo la UI: los comandos del backend se quedan, así que el MCP los sigue viendo.

| Candidato | Líneas aprox. | Nota |
|---|---|---|
| UI de ASE (`src/ase/`, rutas `/ase/*`, selector ASA/ASE, `GameTransitionHero`) | ≈ 31 000 | Solo usas ASA. Hay que cortar las importaciones de 11 archivos (1.3). |
| Discord (`DiscordHub`, `DiscordBot` huérfano, `DiscordControlPanel`, `cluster/DiscordBridgeSettings`, `settings/DiscordIntegration`) | ≈ 5 900 | El puente seguiría funcionando si ya está configurado. |
| Asistente de IA, copiloto, watchdog de IA y diagnóstico de crash con IA (`AIAssistant`, `components/ai`, `utils/ai*`, `aiStore`, `copilotStore`, `crashNotificationStore`) | ≈ 4 800 | Tu MCP con Claude cubre ese papel. |
| Wiki | 358 | — |
| Plugins de AsaApi (`PluginManager`) y traductor de chat (`ChatTranslator`) | ≈ 1 600 | ¿Usas AsaApi? |
| Organización de servidores (carpetas, etiquetas, colores, archivo) | ≈ 2 400 | Con 5 servidores aporta poco. |
| Visor de tribe logs, UPnP, afinidad de CPU (`Hardware`), anticheat, chat cruzado | ≈ 2 600 | Úsalos o no, decide. |
| 10 temas + editor de tema personalizado (`AppearanceSettings`, `themeStore`) | ≈ 1 300 | Se sustituyen por la paleta elegida. |
| Banners de patrocinio y donación (`SponsorBanner`, `DonationAlert`) | ≈ 280 | Vienen del proyecto original. |

### 3.4 Plan por fases

Estrategia: las pantallas nuevas conviven con las antiguas. La fase 1 monta el nuevo armazón y deja las páginas antiguas en sus rutas de siempre hasta que su sustituta esté lista. Así la app sigue siendo usable en todas las fases, y cada fase acaba borrando lo que sustituye. Ninguna fase toca los comandos de Rust.

| Fase | Pantalla | Contenido | Comandos principales | Borra al terminar |
|---|---|---|---|---|
| 1 | Base | Tokens, tipografía, `src/ui/*`, nuevo `AppLayout` con barra lateral por servidor | `get_all_servers`, evento `server-status-change` | `Sidebar`, `TopBar`, temas (si se aprueba) |
| 2 | Clúster | Tabla de los 5 servidores, recursos del PC, acciones en masa y **gestión de clústeres sencilla** (crear, asignar servidores, carpeta e ID, arrancar/parar/reiniciar el clúster) | `get_all_servers`, `get_player_counts`, `get_system_info`, `get_all_server_health`, `start_servers_staggered`, `stop_server`, `update_server`, `rcon_save_world`, `get_clusters`, `create_cluster`, `update_cluster`, `delete_cluster`, `add_server_to_cluster`, `remove_server_from_cluster`, `start_cluster`, `stop_cluster`, `restart_cluster` | `Dashboard`, `ClusterManager`, `EditClusterDialog`, `VisualClusterBuilder` (`CrossChatConfigDialog` se queda hasta decidir el chat entre servidores) |
| 3 | Servidor › Resumen | Cabecera con acciones, recursos del proceso, puertos, accesos a carpetas | `start_server`, `stop_server`, `restart_server`, `update_server`, `get_server_health`, `open_in_explorer`, `get_server_visibility_status`, `check_port_conflicts` | Nada todavía: `ServerManager` se queda hasta que sus otras funciones tengan sitio (ver «Fase 3 hecha») |
| 4 | Servidor › Consola | Log en vivo, RCON, jugadores | `start_log_stream`, `get_server_logs`, `rcon_send_command`, `rcon_get_players`, `rcon_kick_player`, `rcon_ban_player`, `rcon_unban_player`, `rcon_message_player`, `rcon_broadcast` | `LogsConsole` (`RconConsole` se queda, ver «Fase 4 hecha») |
| 5 | Mods | Búsqueda en masa por nombre → IDs, pegar IDs, añadir a varios servidores, instalados y actualizaciones | `search_mods`, `validate_mod_ids`, `install_mod`, `uninstall_mod`, `toggle_mod`, `update_mod_order`, `apply_mods_to_server`, `check_server_mod_updates`, `push_mod_updates` | Nada todavía: `ModManager` pasa a «Más herramientas» y `ModMapHubModal` lo usa `ConfigEditor` (ver «Fase 5 hecha») |
| 6 | Tareas | Rutinas como modelo único (sustituye la cuenta atrás), tareas cron existentes | `get_routines`, `save_routine`, `run_routine_now`, `cancel_routine`, `get_running_routines`, `get_scheduled_tasks` (+ crear, activar y borrar) | `timedShutdownStore`, `TimedShutdownModal` y `ServerTimedShutdownBanner`. `Scheduler` pasa a «Más herramientas» (ver «Fase 6 hecha») |
| 7 | Backups | Lista global y por servidor, restaurar, políticas, etiquetas y protección | 12 comandos `backup` | `Backups` y `BackupPolicies`, borrados (ver «Fase 7 hecha») |
| 8 | Crear o importar servidor | Asistente: ruta → mapa y nombre → puertos (con sugerencia de libres) → instalar con progreso | `install_server`, `import_server`, `preview_import_settings`, `check_port_conflicts`, `cancel_installation`, evento `install-progress` | `InstallServerDialog`, `ImportServerDialog`, borrados (ver «Fase 8 hecha») |
| 9 | Servidor › Config | Ajustes clave por formulario + INI en bruto con diff + historial de copias | `read_config`, `save_config`, `update_server_settings`, `list_config_backups`, `restore_config`, `sync_server_from_ini` | Nada todavía: `ConfigEditor` sigue como editor completo (ver «Fase 9 hecha») |
| 10 | Ajustes y limpieza | Ajustes reducidos; borrar lo aprobado en 3.3 y las rutas antiguas que queden | `get_setting`, `set_setting`, `verify_curseforge_key`, … | Lo aprobado y las pantallas antiguas (ver «Fase 10 hecha») |

El orden es una propuesta: **tú decides la prioridad**. La 1 tiene que ir primero; el resto es independiente entre sí.

Cada fase cierra con:
- `npm run build` sin errores y prueba manual de la pantalla.
- Comprobación de que el MCP responde: `invoke get_all_servers` desde `mcp/server.mjs`, sin arrancar ni parar servidores.
- MR o PR solo con tu aprobación.

### 3.5 Mejoras de backend opcionales (aparte, solo aditivas)

No forman parte del rediseño. Se listan por si las quieres después:

1. Arreglar `cpuPercent` en `get_server_health` (reutilizar un `System` y refrescar dos veces) y registrar en el guardian los servidores que ya estaban en marcha al abrir la app.
2. `resolve_mod_names(names[])` → mejores coincidencias de CurseForge por nombre, para que el MCP no tenga que hacer el bucle.
3. Validar en `validate_mod_ids` que el ID existe en CurseForge, no solo el formato.
4. Pasar a `settings` en la base de datos lo que hoy vive en `localStorage` y que el MCP debería ver (avisos de RCON, historial de actualizaciones).
