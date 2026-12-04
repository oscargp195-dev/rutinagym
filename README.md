# GymQuest 🕹️

Tu rutina de gimnasio convertida en videojuego 8-bit. El personaje empieza siendo un **PALILLO** y evoluciona a **FLACUCHO → ATLETA → MAZADO → BESTIA** (cada 10 niveles, máximo nivel 50) a medida que mejoras en tus ejercicios.

- Sin dependencias: solo necesita **Node.js 18 o superior** (no hace falta `npm install`).
- Los datos se guardan en un JSON (`db.json`), con una copia de seguridad diaria automática (se guardan las 14 últimas).
- Está pensada para el móvil y se puede instalar como app (PWA).

## Instalación en un LXC de Proxmox

1. Crea un CT Debian 12 o Ubuntu (512 MB de RAM y 2 GB de disco sobran).
2. Copia esta carpeta al contenedor, por ejemplo:
   ```bash
   scp -r App root@IP_DEL_LXC:/root/gymquest
   ```
3. Dentro del LXC:
   ```bash
   cd /root/gymquest && ./install.sh
   ```
   Instala Node, crea el servicio `systemd` `gymquest` y lo arranca en el puerto **3000**.
   - Datos: `/var/lib/gymquest/db.json`
   - Logs: `journalctl -u gymquest -f`
   - **Actualizar**: copia la nueva versión y vuelve a ejecutar `./install.sh`. Tus datos no se tocan.

> Para que la penalización por inactividad cuente bien los días, la app usa la fecha del móvil.

### Alternativa con Docker
```bash
docker compose up -d --build   # datos en ./data
```

## Acceso desde el móvil con Tailscale

**Opción A: Tailscale dentro del LXC (recomendada)**

En el host de Proxmox, edita `/etc/pve/lxc/<ID>.conf` y añade (permite usar el dispositivo TUN):
```
lxc.cgroup2.devices.allow: c 10:200 rwm
lxc.mount.entry: /dev/net/tun dev/net/tun none bind,create=file
```
Reinicia el CT y dentro:
```bash
curl -fsSL https://tailscale.com/install.sh | sh
tailscale up
tailscale serve --bg 3000      # HTTPS automático: https://<nombre-lxc>.<tu-tailnet>.ts.net
```
Con `tailscale serve` tienes **HTTPS**, que es necesario para **instalar la app** en el móvil, mantener la pantalla encendida durante el entreno y que funcione sin conexión. Para activarlo, habilita *MagicDNS* y *HTTPS Certificates* en el panel de Tailscale (DNS).

**Opción B:** si Tailscale ya está en el host o en otra máquina con *subnet routing*, entra a `http://IP_LAN_DEL_LXC:3000`. Funciona todo, pero sin HTTPS no se puede instalar como app (solo como acceso directo).

**Instalar en el móvil:** abre la URL → Android/Chrome: menú ⋮ → *Instalar aplicación*. iPhone/Safari: Compartir → *Añadir a pantalla de inicio*.

> ⚠️ La app no tiene contraseña. No la publiques en internet (puertos abiertos o proxy público): con Tailscale solo entran tus dispositivos.

## Cómo se juega

| Acción | XP |
|---|---|
| Completar todas las series planificadas | +100 (proporcional a lo que completes) |
| Volumen (peso × reps; en dominadas se suma tu peso corporal) | +1 por cada 100 kg |
| Ejercicios de tiempo (plancha) | +1 por cada 5 s |
| Récord personal (1RM estimado con la fórmula de Epley, o mejor tiempo) | +50 por cada récord |
| Racha (entrenar sin pasar más de 3 días de descanso) | +10 por día de racha (máx. +100) |
| Más de 3 días sin entrenar | −30 XP por cada día extra (puedes bajar de nivel y *desinflarte*) |

Para pasar del nivel *n* al siguiente necesitas `200 + 30·n` XP. Entrenando unas 3 veces por semana, llegar a BESTIA lleva aproximadamente un año. Los días de gracia, la penalización, tu peso corporal y el descanso entre series se configuran en **AJUSTES**.

La primera vez que haces un ejercicio solo se registra tu marca base. A partir de ahí, cada mejora cuenta como récord.

### Rotación de rutinas
Las rutinas se hacen en orden A → B → A… La pantalla de inicio te muestra cuál toca; si un día quieres hacer otra, la cambias en el desplegable.

### Importar rutinas
En **RUTINAS → IMPORTAR TABLA**, pega desde Excel o Google Sheets (con tabuladores) o un CSV (separado por `,` o `;`):
```
Workout,Exercise,Sets,Reps
Back and Posture,Pull-Up,3,Max
Legs Chest and Shoulders,Plank,3,45 sec
```
También acepta cabeceras en español (`Rutina, Ejercicio, Series, Repeticiones`). Sobre las reps:
- Si las reps incluyen `sec`, `seg` o `min`, el ejercicio se registra en segundos.
- `per side` / `por lado` cuenta el volumen por los dos lados.
- En dominadas, fondos, flexiones y plancha, el campo de kg es **lastre extra**.

Tu historial y tus récords van ligados al **nombre del ejercicio**, así que se conservan aunque reimportes o reemplaces rutinas.

### Animaciones
Cada ejercicio tiene su animación pixel art, que se elige por palabras clave del nombre, en inglés o en español: *pull-up/dominada, pulldown/jalón, row/remo, pullover, rear delt/pájaros, face pull, squat/sentadilla, deadlift/peso muerto, press, incline, lateral, calf/gemelos, plank/plancha, curl, lunge/zancada, push-up/flexiones, crunch/abdominales, overhead/militar*. Si un ejercicio no coincide con ninguna, se usa la animación de curl.

## Desarrollo
```bash
npm start                  # http://localhost:3000
npm run icons              # regenera los iconos PNG a partir del sprite
```
Estructura: `server/game.js` (reglas de XP y niveles), `server/index.js` (API y ficheros estáticos), `public/js/sprites.js` (motor de pixel art), `public/js/app.js` (interfaz).

Fuente: *Press Start 2P* (SIL Open Font License, en `public/fonts/OFL.txt`).
