import createDoomModule from '../build/src/chocolate-doom.js';

// ============================================================================
// CONSTANTES Y UTILIDADES UNIVERSALES DE DOOM v1.9 (COMPATIBLES CON NAVEGADOR)
// ============================================================================

export const BT_ATTACK = 1;          // Bit 0: Disparo
export const BT_USE    = 2;          // Bit 1: Botón Usar / Switch (offset +5)
export const BT_CHANGE = 4;          // Bit 2: Cambio de arma
export const DEMOMARKER = 0x80;      // Marcador final de TIC en Vanilla Doom (128)

/**
 * Parsea un archivo binario .lmp (Vanilla Doom v1.9) directamente desde Uint8Array o ArrayBuffer.
 */
export function parseLMP(data) {
    const bytes = (data instanceof Uint8Array) ? data : new Uint8Array(data);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    if (bytes.length < 14) {
        throw new Error(`Demo .lmp demasiado corto (${bytes.length} bytes).`);
    }

    const header = {
        version: view.getUint8(0),
        skill: view.getUint8(1),
        episode: view.getUint8(2),
        map: view.getUint8(3),
        deathmatch: view.getUint8(4),
        respawnparm: view.getUint8(5),
        fastparm: view.getUint8(6),
        nomonsters: view.getUint8(7),
        consoleplayer: view.getUint8(8),
        playeringame: [
            view.getUint8(9),
            view.getUint8(10),
            view.getUint8(11),
            view.getUint8(12)
        ]
    };

    const tics = [];
    let offset = 13;
    while (offset < bytes.length) {
        if (view.getUint8(offset) === DEMOMARKER) break;
        if (offset + 4 > bytes.length) break;

        const forwardmove = view.getInt8(offset + 0);
        const sidemove = view.getInt8(offset + 1);
        const angleByte = view.getInt8(offset + 2);
        const angleturn = angleByte << 8;
        const buttons = view.getUint8(offset + 3);

        tics.push({ forwardmove, sidemove, angleturn, buttons });
        offset += 4;
    }

    return { header, tics };
}

// ============================================================================
// CONFIGURACIÓN DE WAYPOINTS Y NIVELES (DOOM 2 MAP01 & DOOM 1 E1M1)
// ============================================================================

const MAP_CONFIGS = {
    doom2: {
        title: "DOOM II - MAP01: ENTRYWAY",
        wadPath: '../assets/doom2.wad',
        vfsName: '/doom2.wad',
        spawn: { x: -96, y: 784, z: 56, angleDeg: 90 },
        radarScale: 0.28,
        radarCenter: { x: 800, y: 700 },
        waypoints: [
            { name: "Salida del cuarto inicial", x: 128, y: 1056 },
            { name: "Pasillo principal oeste", x: 640, y: 1056 },
            { name: "Puerta blindada este (Switch)", x: 1024, y: 800 },
            { name: "Cámara del interruptor EXIT", x: 1600, y: 400 }
        ]
    },
    doom1: {
        title: "DOOM 1 - E1M1: HANGAR",
        wadPath: '../assets/doom1.wad',
        vfsName: '/doom1.wad',
        spawn: { x: 1056, y: -3616, z: 0, angleDeg: 90 },
        radarScale: 0.12,
        radarCenter: { x: 2200, y: -3500 },
        waypoints: [
            { name: "Salida cuarto inicial (Door 1)", x: 1056, y: -2800 },
            { name: "Pasillo zig-zag del ácido", x: 2880, y: -3328 },
            { name: "Puerta hacia la oscuridad", x: 3168, y: -3328 },
            { name: "Switch de salida EXIT final", x: 2816, y: -3840 }
        ]
    }
};

// ============================================================================
// RED NEURONAL LITE PARA ROLLOUTS EN VIVO EN EL NAVEGADOR (NEAT BROWSER)
// ============================================================================

class LitePolicy {
    constructor(weights = null) {
        // 6 entradas: [dist/2000, relAngle/180, speed/20, lidarCenter, lidarLeft, lidarRight]
        // 4 salidas: [forward, side, turn, use]
        if (weights) {
            this.weights = new Float32Array(weights);
        } else {
            this.weights = new Float32Array(24);
            for (let i = 0; i < 24; i++) {
                this.weights[i] = (Math.random() * 2 - 1) * 0.5;
            }
        }
    }

    clone() {
        return new LitePolicy(this.weights);
    }

    mutate(rate = 0.2, power = 0.4) {
        for (let i = 0; i < this.weights.length; i++) {
            if (Math.random() < rate) {
                this.weights[i] += (Math.random() * 2 - 1) * power;
            }
        }
    }

    evaluate(inputs) {
        const outputs = [0, 0, 0, 0];
        for (let o = 0; o < 4; o++) {
            let sum = 0;
            for (let i = 0; i < 6; i++) {
                sum += inputs[i] * this.weights[o * 6 + i];
            }
            outputs[o] = Math.tanh(sum);
        }
        return outputs;
    }
}

// ============================================================================
// DASHBOARD TÁCTICO INTERACTIVO
// ============================================================================

class DoomDashboard {
    constructor() {
        // Elementos DOM
        this.dom = {
            wadSelect: document.getElementById('wadSelect'),
            modeSelect: document.getElementById('modeSelect'),
            btnStart: document.getElementById('btnStart'),
            btnReset: document.getElementById('btnReset'),
            btnLoadLmp: document.getElementById('btnLoadLmp'),
            lmpFileInput: document.getElementById('lmpFileInput'),
            doomCanvas: document.getElementById('doomCanvas'),
            radarCanvas: document.getElementById('radarCanvas'),
            txtEngineStatus: document.getElementById('txtEngineStatus'),
            txtFps: document.getElementById('txtFps'),
            txtTic: document.getElementById('txtTic'),
            txtCoords: document.getElementById('txtCoords'),
            txtCurrentGoal: document.getElementById('txtCurrentGoal'),
            txtProgressPct: document.getElementById('txtProgressPct'),
            progressFill: document.getElementById('progressFill'),
            valGen: document.getElementById('valGen'),
            valWaypoint: document.getElementById('valWaypoint'),
            valBestTics: document.getElementById('valBestTics'),
            valSpeed: document.getElementById('valSpeed'),
            valBtUse: document.getElementById('valBtUse'),
            valLidar: document.getElementById('valLidar'),
            logContainer: document.getElementById('logContainer'),
            btnClearTrails: document.getElementById('btnClearTrails'),
            btnSpeed1x: document.getElementById('btnSpeed1x'),
            btnSpeed2x: document.getElementById('btnSpeed2x'),
            btnSpeed10x: document.getElementById('btnSpeed10x'),
            btnStepTic: document.getElementById('btnStepTic')
        };

        // Contextos 2D
        this.ctxDoom = this.dom.doomCanvas.getContext('2d');
        this.imgData = this.ctxDoom.createImageData(320, 200);
        this.ctxRadar = this.dom.radarCanvas.getContext('2d');

        // Estado del Motor WASM
        this.module = null;
        this.isLoaded = false;
        this.isRunning = false;
        this.simSpeed = 1; // 1, 2, 10
        this.currentWadKey = 'doom2';
        this.playerMobjPtr = 0;
        this.ticcmdPtr = 0;
        this.currentTic = 0;

        // Estado de Aprendizaje Autónomo
        this.generation = 1;
        this.activeWaypointIdx = 0;
        this.bestTicsForWaypoint = null;
        this.bestPolicy = new LitePolicy();
        this.activePolicy = new LitePolicy();
        this.currentEpisodeTics = 0;
        this.maxTicsPerEpisode = 35 * 12; // 12 segundos por intento (420 tics)

        // Telemetría & Estelas
        this.historyTrails = [];
        this.currentTrail = [];
        this.bestTrail = [];
        this.lastPlayerState = null;

        // Replay LMP
        this.loadedDemo = null;
        this.demoTicIndex = 0;

        this.initEvents();
    }

    log(msg, type = 'info') {
        const entry = document.createElement('div');
        entry.className = `log-entry ${type}`;
        const timeStr = new Date().toLocaleTimeString();
        entry.innerText = `[${timeStr}] ${msg}`;
        this.dom.logContainer.appendChild(entry);
        this.dom.logContainer.scrollTop = this.dom.logContainer.scrollHeight;
    }

    initEvents() {
        this.dom.btnStart.addEventListener('click', () => {
            if (!this.isRunning) {
                this.start();
            } else {
                this.pause();
            }
        });

        this.dom.btnReset.addEventListener('click', () => this.resetSimulation());

        this.dom.wadSelect.addEventListener('change', async (e) => {
            this.currentWadKey = e.target.value;
            this.log(`Cambiando juego objetivo a ${MAP_CONFIGS[this.currentWadKey].title}...`);
            await this.loadEngine();
            this.resetSimulation();
        });

        this.dom.modeSelect.addEventListener('change', (e) => {
            const mode = e.target.value;
            this.dom.btnLoadLmp.style.display = (mode === 'demo') ? 'inline-block' : 'none';
            this.log(`Modo de operación cambiado a: ${mode}`);
        });

        this.dom.btnLoadLmp.addEventListener('click', () => this.dom.lmpFileInput.click());
        this.dom.lmpFileInput.addEventListener('change', (e) => this.handleLmpUpload(e));

        this.dom.btnClearTrails.addEventListener('click', () => {
            this.historyTrails = [];
            this.currentTrail = [];
            this.bestTrail = [];
            this.log("Estelas históricas del radar limpiadas.");
        });

        // Controles de Velocidad
        const setSpeedBtn = (btn, speed) => {
            [this.dom.btnSpeed1x, this.dom.btnSpeed2x, this.dom.btnSpeed10x].forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            this.simSpeed = speed;
            this.log(`Velocidad de simulación fijada en ${speed}x.`);
        };

        this.dom.btnSpeed1x.addEventListener('click', () => setSpeedBtn(this.dom.btnSpeed1x, 1));
        this.dom.btnSpeed2x.addEventListener('click', () => setSpeedBtn(this.dom.btnSpeed2x, 2));
        this.dom.btnSpeed10x.addEventListener('click', () => setSpeedBtn(this.dom.btnSpeed10x, 10));

        this.dom.btnStepTic.addEventListener('click', () => {
            if (this.isLoaded) {
                this.simStep();
                this.renderAll();
            }
        });
    }

    async loadEngine() {
        this.dom.txtEngineStatus.innerText = "Cargando...";
        const config = MAP_CONFIGS[this.currentWadKey];

        try {
            this.log(`Descargando ${config.title} desde ${config.wadPath}...`);
            const res = await fetch(config.wadPath);
            if (!res.ok) throw new Error(`No se pudo descargar el IWAD: ${config.wadPath}`);
            const wadBuffer = await res.arrayBuffer();

            this.log("Instanciando módulo WebAssembly de Chocolate Doom...");
            this.module = await createDoomModule({
                noInitialRun: true,
                print: (t) => console.log(`[WASM] ${t}`),
                printErr: (e) => console.error(`[WASM-ERR] ${e}`)
            });

            // Montaje en VFS
            this.module.FS.writeFile(config.vfsName, new Uint8Array(wadBuffer));

            // Boot C decapitado
            this.module._init_headless_doom();
            this.isLoaded = true;
            this.dom.txtEngineStatus.innerText = "Online";
            this.log(`Motor inicializado correctamente con ${config.title}.`, 'success');
        } catch (err) {
            this.dom.txtEngineStatus.innerText = "Error";
            this.log(`Fallo al inicializar: ${err.message}`, 'err');
            console.error(err);
        }
    }

    resetSimulation() {
        if (!this.module || !this.isLoaded) return;

        this.module._start_tas_map();
        this.playerMobjPtr = 0;

        for (let i = 0; i < 200; i++) {
            this.module._run_single_tic();
            this.playerMobjPtr = this.module._get_player_mobj_pointer();
            if (this.playerMobjPtr !== 0) {
                this.module._run_single_tic();
                break;
            }
        }

        if (this.playerMobjPtr === 0) {
            this.log("Error al alocar mobj_t del jugador tras reset.", 'err');
            return;
        }

        this.ticcmdPtr = this.module._get_ticcmd_pointer();
        this.currentTic = 0;
        this.currentEpisodeTics = 0;
        this.currentTrail = [];
        this.demoTicIndex = 0;

        const config = MAP_CONFIGS[this.currentWadKey];
        this.dom.valWaypoint.innerText = `${this.activeWaypointIdx + 1} / ${config.waypoints.length}`;
        this.dom.txtCurrentGoal.innerText = config.waypoints[this.activeWaypointIdx].name;

        this.lastPlayerState = this.readPlayerState();
        this.renderAll();
        this.log(`Nivel reiniciado. Spawn asentado en (${this.lastPlayerState.x.toFixed(1)}, ${this.lastPlayerState.y.toFixed(1)}).`);
    }

    readPlayerState() {
        if (!this.playerMobjPtr || !this.module) return null;
        const dv = new DataView(this.module.HEAPU8.buffer);
        const ptr = this.playerMobjPtr;

        const x = dv.getInt32(ptr + 12, true) / 65536.0;
        const y = dv.getInt32(ptr + 16, true) / 65536.0;
        const z = dv.getInt32(ptr + 20, true) / 65536.0;
        const angleBam = dv.getUint32(ptr + 32, true);
        const angleDeg = (angleBam / 4294967296.0) * 360.0;
        const momx = dv.getInt32(ptr + 72, true) / 65536.0;
        const momy = dv.getInt32(ptr + 76, true) / 65536.0;
        const speed = Math.sqrt(momx * momx + momy * momy);
        const health = dv.getInt32(ptr + 108, true);

        // Lidar nativo C (rayos en -45, -20, 0, 20, 45 deg)
        let lidarDist = 0;
        let lidarAngles = [-45, -20, 0, 20, 45];
        let lidarRays = [];

        if (typeof this.module._get_ray_distance === 'function') {
            for (let a of lidarAngles) {
                const dist = this.module._get_ray_distance(a);
                lidarRays.push({ offsetDeg: a, distance: dist });
                if (a === 0) lidarDist = dist;
            }
        }

        return { x, y, z, angleBam, angleDeg, momx, momy, speed, health, lidarDist, lidarRays };
    }

    injectTicCmd(cmd) {
        if (!this.ticcmdPtr || !this.module) return;
        const dv = new DataView(this.module.HEAPU8.buffer);
        const ptr = this.ticcmdPtr;

        // Inyección FFI verificada con d_ticcmd.h real de Chocolate Doom:
        dv.setInt8(ptr + 0, cmd.forwardmove || 0);
        dv.setInt8(ptr + 1, cmd.sidemove || 0);
        dv.setInt16(ptr + 2, cmd.angleturn || 0, true);
        dv.setUint8(ptr + 4, 0);                 // chatchar
        dv.setUint8(ptr + 5, cmd.buttons || 0); // CRÍTICO: offset real +5 en Chocolate Doom
        dv.setUint8(ptr + 6, 0);                 // consistancy
        dv.setUint8(ptr + 7, 0);                 // buttons2
    }

    simStep() {
        if (!this.isLoaded) return;

        const mode = this.dom.modeSelect.value;
        const state = this.readPlayerState();
        if (!state) return;

        let cmd = { forwardmove: 0, sidemove: 0, angleturn: 0, buttons: 0 };

        if (mode === 'train') {
            cmd = this.stepAutonomousLearning(state);
        } else if (mode === 'demo' && this.loadedDemo) {
            cmd = this.stepDemoPlayback();
        } else {
            // Modo libre o por defecto (idle o manual)
            cmd = { forwardmove: 0, sidemove: 0, angleturn: 0, buttons: 0 };
        }

        this.injectTicCmd(cmd);
        this.module._run_single_tic();
        this.currentTic++;
        this.currentEpisodeTics++;

        const newState = this.readPlayerState();
        this.lastPlayerState = newState;
        this.currentTrail.push({ x: newState.x, y: newState.y });

        // Actualizar UI Táctica
        this.updateHUD(newState, cmd);
    }

    stepAutonomousLearning(state) {
        const config = MAP_CONFIGS[this.currentWadKey];
        const targetWp = config.waypoints[this.activeWaypointIdx];

        const dx = targetWp.x - state.x;
        const dy = targetWp.y - state.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // Verificar si conquistó el Waypoint actual (radio de 72 unidades)
        if (dist < 72) {
            this.log(`🎯 ¡WAYPOINT ${this.activeWaypointIdx + 1} CONQUISTADO! (${targetWp.name}) en ${this.currentEpisodeTics} TICs.`, 'success');
            this.bestPolicy = this.activePolicy.clone();
            this.bestTrail = [...this.currentTrail];
            this.bestTicsForWaypoint = this.currentEpisodeTics;

            this.activeWaypointIdx++;
            if (this.activeWaypointIdx >= config.waypoints.length) {
                this.log(`🏆 ¡MAPA TERMINADO CON ÉXITO AUTÓNOMO!`, 'success');
                this.activeWaypointIdx = 0; // Loop o siguiente nivel
            }

            this.resetSimulation();
            return { forwardmove: 0, sidemove: 0, angleturn: 0, buttons: 0 };
        }

        // Si se agota el tiempo del episodio, mutar y reiniciar
        if (this.currentEpisodeTics >= this.maxTicsPerEpisode) {
            this.historyTrails.push([...this.currentTrail]);
            if (this.historyTrails.length > 20) this.historyTrails.shift();

            this.generation++;
            this.activePolicy = this.bestPolicy.clone();
            this.activePolicy.mutate(0.25, 0.5); // Mutación de exploración
            this.resetSimulation();
            return { forwardmove: 0, sidemove: 0, angleturn: 0, buttons: 0 };
        }

        // Normalización de entradas para la red neuronal Lite
        const targetAngleDeg = Math.atan2(dy, dx) * (180.0 / Math.PI);
        let relAngle = targetAngleDeg - state.angleDeg;
        while (relAngle <= -180) relAngle += 360;
        while (relAngle > 180) relAngle -= 360;

        const rayCenter = state.lidarRays[2] ? state.lidarRays[2].distance / 1024.0 : 1.0;
        const rayLeft   = state.lidarRays[0] ? state.lidarRays[0].distance / 1024.0 : 1.0;
        const rayRight  = state.lidarRays[4] ? state.lidarRays[4].distance / 1024.0 : 1.0;

        const inputs = [
            Math.min(dist / 2000.0, 1.0),
            relAngle / 180.0,
            state.speed / 20.0,
            rayCenter,
            rayLeft,
            rayRight
        ];

        const acts = this.activePolicy.evaluate(inputs);

        // Mapeo a ticcmd_t
        const forwardmove = Math.round(acts[0] * 50);
        const sidemove = Math.round(acts[1] * 50);
        const angleturn = Math.round(acts[2] * 3500);
        const buttons = (acts[3] > 0.2) ? BT_USE : 0; // Pulsa BT_USE si la IA lo decide

        return { forwardmove, sidemove, angleturn, buttons };
    }

    stepDemoPlayback() {
        if (!this.loadedDemo || this.demoTicIndex >= this.loadedDemo.tics.length) {
            this.log("Demo terminada. Reiniciando replay...", 'info');
            this.demoTicIndex = 0;
            this.resetSimulation();
            return { forwardmove: 0, sidemove: 0, angleturn: 0, buttons: 0 };
        }

        const tic = this.loadedDemo.tics[this.demoTicIndex++];
        return tic;
    }

    async handleLmpUpload(e) {
        const file = e.target.files[0];
        if (!file) return;

        try {
            const buf = await file.arrayBuffer();
            this.loadedDemo = parseLMP(new Uint8Array(buf));
            this.log(`Demo ${file.name} cargada: ${this.loadedDemo.tics.length} TICs. Versión: ${this.loadedDemo.header.version}`, 'success');
            this.demoTicIndex = 0;
            this.resetSimulation();
        } catch (err) {
            this.log(`Error al parsear .lmp: ${err.message}`, 'err');
        }
    }

    updateHUD(state, cmd) {
        const config = MAP_CONFIGS[this.currentWadKey];
        this.dom.txtTic.innerText = this.currentTic;
        this.dom.txtCoords.innerText = `X: ${state.x.toFixed(1)} | Y: ${state.y.toFixed(1)} | ${state.angleDeg.toFixed(1)}°`;

        this.dom.valGen.innerText = `Gen #${this.generation}`;
        this.dom.valWaypoint.innerText = `${this.activeWaypointIdx + 1} / ${config.waypoints.length}`;
        this.dom.valBestTics.innerText = this.bestTicsForWaypoint ? `${this.bestTicsForWaypoint} T` : '--';
        this.dom.valSpeed.innerText = `${state.speed.toFixed(2)} u/tic`;

        // Indicador SR50 (>= 9.5 u/tic es rango SR50)
        if (state.speed >= 9.5) {
            this.dom.valSpeed.classList.add('active');
        } else {
            this.dom.valSpeed.classList.remove('active');
        }

        // BT_USE (+5)
        if (cmd.buttons & BT_USE) {
            this.dom.valBtUse.innerText = "ACTIVO [USE]";
            this.dom.valBtUse.classList.add('pulse');
        } else {
            this.dom.valBtUse.innerText = "INACTIVO";
            this.dom.valBtUse.classList.remove('pulse');
        }

        // Lidar Frontal
        this.dom.valLidar.innerText = `${state.lidarDist.toFixed(0)} u`;

        // Barra de Progreso
        const progressPct = ((this.activeWaypointIdx / config.waypoints.length) * 100);
        this.dom.txtProgressPct.innerText = `${progressPct.toFixed(1)}%`;
        this.dom.progressFill.style.width = `${progressPct}%`;
    }

    renderAll() {
        this.renderDoomFramebuffer();
        this.renderRadar();
    }

    renderDoomFramebuffer() {
        if (!this.module || !this.isLoaded) return;

        const screenPtr = this.module._get_screen_buffer();
        const playpalPtr = this.module._get_playpal_pointer();
        if (!screenPtr || !playpalPtr) return;

        const memory = this.module.HEAPU8;
        const data = this.imgData.data;

        // Decodificación directa y veloz de 8-bit a 32-bit RGBA
        for (let i = 0; i < 64000; i++) {
            const palIndex = memory[screenPtr + i];
            const palOff = playpalPtr + (palIndex * 3);
            const p = i * 4;

            data[p + 0] = memory[palOff + 0]; // R
            data[p + 1] = memory[palOff + 1]; // G
            data[p + 2] = memory[palOff + 2]; // B
            data[p + 3] = 255;                // A
        }

        this.ctxDoom.putImageData(this.imgData, 0, 0);
    }

    renderRadar() {
        const ctx = this.ctxRadar;
        const w = this.dom.radarCanvas.width;
        const h = this.dom.radarCanvas.height;
        const config = MAP_CONFIGS[this.currentWadKey];

        // Fondo oscuro táctico
        ctx.fillStyle = "#090c10";
        ctx.fillRect(0, 0, w, h);

        // Cuadrícula sutil
        ctx.strokeStyle = "#141c28";
        ctx.lineWidth = 1;
        const gridSize = 40;
        for (let x = 0; x < w; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
        }
        for (let y = 0; y < h; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        const toScreen = (mapX, mapY) => {
            const relX = (mapX - config.radarCenter.x) * config.radarScale;
            const relY = -(mapY - config.radarCenter.y) * config.radarScale; // Invertir Y para coordenadas de pantalla
            return {
                x: (w / 2) + relX,
                y: (h / 2) + relY
            };
        };

        // 1. Dibujar Estelas Históricas (Intentos anteriores de la IA)
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(255, 51, 102, 0.25)";
        for (const trail of this.historyTrails) {
            if (trail.length < 2) continue;
            ctx.beginPath();
            const p0 = toScreen(trail[0].x, trail[0].y);
            ctx.moveTo(p0.x, p0.y);
            for (let i = 1; i < trail.length; i++) {
                const p = toScreen(trail[i].x, trail[i].y);
                ctx.lineTo(p.x, p.y);
            }
            ctx.stroke();
        }

        // 2. Dibujar Mejor Estela Registrada (Verde neón brillante)
        if (this.bestTrail.length > 1) {
            ctx.lineWidth = 2;
            ctx.strokeStyle = "rgba(0, 255, 102, 0.85)";
            ctx.beginPath();
            const p0 = toScreen(this.bestTrail[0].x, this.bestTrail[0].y);
            ctx.moveTo(p0.x, p0.y);
            for (let i = 1; i < this.bestTrail.length; i++) {
                const p = toScreen(this.bestTrail[i].x, this.bestTrail[i].y);
                ctx.lineTo(p.x, p.y);
            }
            ctx.stroke();
        }

        // 3. Dibujar Estela Actual (Amarillo/Cian)
        if (this.currentTrail.length > 1) {
            ctx.lineWidth = 2;
            ctx.strokeStyle = "rgba(0, 240, 255, 0.8)";
            ctx.beginPath();
            const p0 = toScreen(this.currentTrail[0].x, this.currentTrail[0].y);
            ctx.moveTo(p0.x, p0.y);
            for (let i = 1; i < this.currentTrail.length; i++) {
                const p = toScreen(this.currentTrail[i].x, this.currentTrail[i].y);
                ctx.lineTo(p.x, p.y);
            }
            ctx.stroke();
        }

        // 4. Dibujar Waypoints
        for (let i = 0; i < config.waypoints.length; i++) {
            const wp = config.waypoints[i];
            const p = toScreen(wp.x, wp.y);
            const isActive = (i === this.activeWaypointIdx);

            // Halo del waypoint activo
            if (isActive) {
                ctx.fillStyle = "rgba(0, 240, 255, 0.2)";
                ctx.beginPath();
                ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.fillStyle = isActive ? "#00f0ff" : "#ffd700";
            ctx.beginPath();
            ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "#000";
            ctx.font = "bold 9px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText((i + 1).toString(), p.x, p.y);

            // Nombre del waypoint
            ctx.fillStyle = isActive ? "#00f0ff" : "#8899aa";
            ctx.font = "10px monospace";
            ctx.textAlign = "left";
            ctx.fillText(wp.name, p.x + 12, p.y - 4);
        }

        // 5. Dibujar Marine y Rayos Lidar
        const state = this.lastPlayerState;
        if (state) {
            const mp = toScreen(state.x, state.y);

            // Dibujar Rayos Lidar (Raycasting nativo de Doom)
            if (state.lidarRays && state.lidarRays.length > 0) {
                ctx.lineWidth = 1;
                for (const ray of state.lidarRays) {
                    const totalAngleDeg = state.angleDeg + ray.offsetDeg;
                    const rad = totalAngleDeg * (Math.PI / 180.0);
                    const hitMapX = state.x + Math.cos(rad) * ray.distance;
                    const hitMapY = state.y + Math.sin(rad) * ray.distance;
                    const hp = toScreen(hitMapX, hitMapY);

                    // Línea láser
                    ctx.strokeStyle = "rgba(0, 240, 255, 0.4)";
                    ctx.beginPath();
                    ctx.moveTo(mp.x, mp.y);
                    ctx.lineTo(hp.x, hp.y);
                    ctx.stroke();

                    // Punto de impacto
                    ctx.fillStyle = "#00f0ff";
                    ctx.fillRect(hp.x - 2, hp.y - 2, 4, 4);
                }
            }

            // Halo de BT_USE (si está pulsando el botón +5)
            const dv = new DataView(this.module.HEAPU8.buffer);
            const currentButtons = dv.getUint8(this.ticcmdPtr + 5);
            if (currentButtons & BT_USE) {
                ctx.fillStyle = "rgba(255, 215, 0, 0.5)";
                ctx.beginPath();
                ctx.arc(mp.x, mp.y, 16, 0, Math.PI * 2);
                ctx.fill();
            }

            // Cuerpo del Marine (Círculo de colisión radio 16 u)
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(mp.x, mp.y, 6, 0, Math.PI * 2);
            ctx.fill();

            // Vector de orientación del Marine (Triángulo)
            const angleRad = state.angleDeg * (Math.PI / 180.0);
            const tipX = mp.x + Math.cos(angleRad) * 14;
            const tipY = mp.y - Math.sin(angleRad) * 14; // Eje Y invertido en pantalla
            ctx.strokeStyle = "#00ff66";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(mp.x, mp.y);
            ctx.lineTo(tipX, tipY);
            ctx.stroke();
        }
    }

    start() {
        if (!this.isLoaded) return;
        this.isRunning = true;
        this.dom.btnStart.innerText = "⏸ Pausar";
        this.dom.btnStart.classList.remove('primary');
        this.dom.btnStart.classList.add('success');
        this.log("Simulación en ejecución.", 'info');

        let lastTime = performance.now();
        let frameCount = 0;

        const loop = (currentTime) => {
            if (!this.isRunning) return;

            // Medición de FPS
            frameCount++;
            if (currentTime - lastTime >= 1000) {
                this.dom.txtFps.innerText = frameCount.toFixed(1);
                frameCount = 0;
                lastTime = currentTime;
            }

            // Ejecutar según velocidad seleccionada
            for (let s = 0; s < this.simSpeed; s++) {
                this.simStep();
            }

            this.renderAll();
            requestAnimationFrame(loop);
        };

        requestAnimationFrame(loop);
    }

    pause() {
        this.isRunning = false;
        this.dom.btnStart.innerText = "▶ Reanudar";
        this.dom.btnStart.classList.remove('success');
        this.dom.btnStart.classList.add('primary');
        this.log("Simulación pausada.");
    }
}

// Inicializar Dashboard al cargar el DOM
window.addEventListener('DOMContentLoaded', async () => {
    const dashboard = new DoomDashboard();
    await dashboard.loadEngine();
    dashboard.resetSimulation();
});
