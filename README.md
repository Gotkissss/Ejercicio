# Mi Rutina 🏋️‍♂️🏊

App web personal (PWA) para seguir la rutina de gimnasio y natación, con temporizadores, registro de series, sugerencias de peso y progreso. Funciona sin internet y se instala en el celular como app.

- **Frontend:** Vite + React + TypeScript (CSS simple, sin librerías de UI).
- **Servidor:** Express mínimo (`server.js`) que sirve el build y, opcionalmente, exige usuario y contraseña.
- **Entrenamientos:** solo en tu dispositivo (IndexedDB, con respaldo en localStorage). Exportar/Importar en JSON desde **Entreno → Ajustes**.
- **Hábitos:** en tu Habit Tracker de Notion, a través del servidor. El teléfono guarda una copia para usarlos sin internet.

## Uso local

```bash
npm install
npm run dev          # desarrollo con recarga en http://localhost:5173
npm test             # tests unitarios (Vitest)
npm run build        # build de producción en dist/
npm start            # sirve dist/ en http://localhost:3000
```

Para probar la contraseña localmente: copia `.env.example` a `.env`, rellena `APP_USER` y `APP_PASSWORD`, y ejecuta `node --env-file=.env server.js`.

## Editar la rutina

Todo está en **`src/data/routine.ts`**: ejercicios, series, reps, descansos (en segundos), notas, el calendario semanal, la natación y las reglas de progresión. No necesitas tocar los componentes.

- Mismo ejercicio en dos días → usa el mismo `id` para compartir historial.
- `progression: 'upper'` sube 1–2.5 kg; `'lower'` sube 2.5–5 kg (configurable en `PROGRESSION`).
- Natación: un bloque es una lista de `interval` y `repeat`; los `repeat` se expanden solos (p. ej. 8 × 30 s/30 s).

Después de editar, ejecuta `npm test` para comprobar que todo cuadra (por ejemplo, que cada sesión de natación siga sumando ~90 min).

## Hábitos (Notion)

La sección **Hábitos** lee y escribe en tu Habit Tracker; no hay que tocar código para cambiarlos:

- **Cada casilla** de la base de datos es un hábito (menos la llamada "Checkbox"). Si agregas, renombras o borras una, la app se actualiza sola en un minuto o al abrirla.
- **La lista "Habit List"** de la página da el ícono, la descripción y el orden. El nombre debe coincidir con la casilla: `🏋️ Ejercicio: entrenar 4-5 veces por semana.`
- **Meta semanal:** si la descripción dice "N veces por semana", la meta es N; si no, 7.
- **Días:** si falta la fila de un día, se crea al marcar el primer hábito.

Para activarla, define `NOTION_TOKEN` (el token de tu integración de Notion, conectada a la página) junto con `APP_USER` y `APP_PASSWORD`. Sin contraseña la sección queda bloqueada, para que nadie con el enlace pueda cambiar tu Notion.

Para probar en local: copia `.env.example` a `.env`, rellena `NOTION_TOKEN` y `HABITS_OPEN=1`, ejecuta `node --env-file=.env server.js` y, en otra terminal, `npm run dev`.

El código está en `server/habits.js` (Notion), `src/lib/marks.ts` (sincronización, compartida con el horario) y `src/screens/HabitsScreen.tsx`. Los íconos y colores, en `src/data/habitLooks.ts`.

## Horario (Notion)

La sección **Horario** lee tu página "My Class Schedule": una columna por día (con el nombre del día como imagen) y una tarjeta por actividad, con su nombre y sus horas. Si la editas en Notion, la app se actualiza sola en un minuto o al abrirla.

Lo que completas se guarda por fecha en la columna de texto **Horario** del Habit Tracker (`Gimnasio #13a049d2 · Piscina #97fee7e2`), y de ahí lo lee también el widget de la compu. No borres los códigos: identifican cada actividad. Si cambias el formato, cámbialo también en `src/schedule.js` del widget.

Usa el mismo `NOTION_TOKEN`. `NOTION_SCHEDULE_PAGE` (opcional) fija el id de la página; si no, se busca una con "schedule" u "horario" en el título.

## Vicios

Los contadores de **Mi día → Vicios** se guardan solo en el teléfono y van incluidos en **Entreno → Ajustes → Exportar respaldo**.

## Tekras (panel de avance)

La sección **Tekras** muestra tus tareas de trabajo y tu jornada desde `avances.tekras.net`, y avisa en el teléfono cuando tu jefe te asigna una tarea.

- **Vincular:** escribe tu clave del panel (la tuya, no la de tu jefe) una vez por dispositivo.
- **Completar una tarea** la marca en Notion; **iniciar jornada** la registra en el panel. En los dos casos tu jefe recibe su aviso de siempre.
- **Avisos:** en iPhone requieren iOS 16.4 o más y la app en la pantalla de inicio. Se activan y se prueban desde la misma sección.
- **Opcional:** `PANEL_URL` cambia la dirección del panel (por defecto, `https://avances.tekras.net`). Usa el mismo `NOTION_TOKEN` de los hábitos.

El código está en `server/tekras.js`, `src/tekrasStore.ts`, `src/lib/push.ts` y `src/screens/TekrasScreen.tsx`; los avisos se reciben en `sw/sw.js`.

## Control de la compu

La sección **Compu** maneja tu computadora: volumen, lo que suena, aplicaciones, pantalla en
vivo y capturas, mouse, teclado y energía. Necesita el programa **Control PC** (Windows) abierto
en la compu; se vincula una vez escaneando el código que muestra.

**Irme a dormir** cierra todo (menos HabitGuard, el audio y Windows) y deja la compu en espera; la
despierta la tarea de la alarma. Si algo quedó sin guardar, pregunta antes.

- El servidor (`server/remote.js`) solo pasa mensajes. Van cifrados y firmados entre el teléfono y
  la compu con una clave que el servidor no conoce (`src/lib/remote.ts`).
- El teléfono, además, necesita sesión: sin `APP_USER` y `APP_PASSWORD` no funciona.
- Solo hay conexión mientras la sección está abierta, y un teléfono a la vez.
- La clave se guarda en el teléfono y **no** va en el respaldo.

## Subir a GitHub

Repositorio: <https://github.com/Gotkissss/Ejercicio>. En la carpeta del proyecto, la primera vez:

```bash
git init
git add .
git commit -m "Mi Rutina: primera versión"
git branch -M main
git remote add origin https://github.com/Gotkissss/Ejercicio.git
git push -u origin main
```

Para subir cambios después: `git add .`, `git commit -m "lo que cambiaste"` y `git push`.

## Desplegar en Railway

1. Entra a [railway.com](https://railway.com) → **New Project** → **Deploy from GitHub repo** → elige `Gotkissss/Ejercicio` (autoriza a Railway a ver el repo si te lo pide).
2. Railway detecta Node solo: ejecuta `npm install`, luego `npm run build` y arranca con `npm start`. El servidor escucha en `process.env.PORT`, que Railway asigna (no definas `PORT`).
3. **Usuario y contraseña:** en el servicio → pestaña **Variables** → **New Variable**:
   - `APP_USER` = el usuario que quieras
   - `APP_PASSWORD` = una contraseña larga

   - `NOTION_TOKEN` = el token de tu integración de Notion (para la sección Hábitos)

   La contraseña se escribe una vez por dispositivo y la sesión queda guardada (se renueva con el uso). Cambiarla cierra todas las sesiones, por ejemplo si pierdes el teléfono.

   Railway vuelve a desplegar solo. Sin usuario y contraseña la app queda abierta a cualquiera con el enlace, y los hábitos no se activan.
4. **Dominio público:** pestaña **Settings** → **Networking** → **Generate Domain**. Obtendrás algo como `https://mi-rutina-production.up.railway.app`.
5. Cada `git push` a `main` vuelve a desplegar automáticamente.

> Las herramientas de build (Vite, TypeScript) están en `dependencies` a propósito, para que el build funcione aunque Railway instale solo dependencias de producción.

### (Opcional) API oficial de MuscleWiki

Apagada por defecto. Para activarla, agrega la variable `MUSCLEWIKI_API_KEY` en Railway. El servidor llama a `https://api.musclewiki.com/search` con el header `X-API-Key`, así que la llave nunca llega al navegador, y aparecen botones extra "MuscleWiki (oficial)". Las llaves del plan BASIC solo sirven en el Playground de MuscleWiki; para usarla desde la app necesitas un plan con acceso por API. El código está en `src/lib/videoProvider.ts` y `server.js`.

## Instalar en el celular

Abre la URL de Railway en el celular e inicia sesión con tu usuario y contraseña. Luego:

- **Android (Chrome):** menú ⋮ → **Instalar app** (o "Agregar a pantalla principal").
- **iPhone (Safari):** botón **Compartir** → **Agregar a inicio**.

Se abre a pantalla completa, con tema oscuro, y funciona sin internet en el gimnasio (el service worker guarda la app la primera vez que la abres con conexión).

## Notas importantes

- **Temporizadores:** se calculan con timestamps (`Date.now()`), así que el tiempo es exacto aunque apagues la pantalla o cambies de app. Pero el navegador **no puede sonar ni vibrar mientras la pantalla está apagada**: por eso la app pide mantener la pantalla encendida (Screen Wake Lock). Si la apagas, al volver verás el tiempo correcto y sonará el aviso.
- **Sonido en iPhone:** el audio se activa al tocar cualquier botón; revisa que el interruptor de silencio no esté activado. iOS no permite vibrar desde la web.
- **Respaldos:** los datos viven solo en el navegador del teléfono. Si borras los datos de Safari/Chrome o desinstalas la app, se pierden. Exporta un respaldo en **Entreno → Ajustes** de vez en cuando.
- **Semanas:** la semana 1 empieza en la fecha de "Inicio del programa" (Ajustes). Semanas 1–2: adaptación. Después de 8 semanas de entrenamiento se sugiere una de descarga (semanas 9, 18, 27...).

## Estructura

```
server.js                 Servidor Express (Basic Auth, estáticos, proxy MuscleWiki)
sw/sw.js                  Plantilla del service worker (el build inyecta la lista de archivos)
public/                   manifest, íconos (regenerables con `npm run icons`)
src/data/routine.ts       ← LA RUTINA (editable)
src/lib/                  Lógica pura: timer, progresión, plan de gym, natación, almacenamiento
src/screens/              Hoy, Gym, Natación, Progreso, Ajustes
tests/                    Tests de Vitest
```
