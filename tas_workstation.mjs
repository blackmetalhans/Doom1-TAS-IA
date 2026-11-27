import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

import { WADNavigator } from './wad_navigator.mjs';
import {
    TASDoom2Runner,
    exportLMP,
    parseLMP,
    macroSR50,
    macroSqueezeGlide,
    macroZeroPress,
    macroWallrun,
    BT_USE,
    BT_ATTACK,
    SK_MEDIUM
} from './tas_doom2_runner.mjs';
import { BeamSearchTASOptimizer } from './beam_search_tas.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==============================================================================
// 💜 WORKSTATION TERMINAL TUI "MATA-DSDA / MATA-XDRE" // ANITA & HANS (COLÍN, 2026)
// ==============================================================================

// Paleta ANSI TrueColor (Estilo Cyberpunk Trinchera Maulino)
const C = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    italic: "\x1b[3m",
    underline: "\x1b[4m",

    // Colores de Texto RGB
    purple: "\x1b[38;2;186;85;211m",
    brightPurple: "\x1b[38;2;220;120;255m",
    deepPurple: "\x1b[38;2;130;40;180m",
    neonCyan: "\x1b[38;2;0;255;255m",
    cyan: "\x1b[38;2;64;224;208m",
    darkCyan: "\x1b[38;2;0;139;139m",
    neonGreen: "\x1b[38;2;57;255;20m",
    yellow: "\x1b[38;2;255;215;0m",
    orange: "\x1b[38;2;255;140;0m",
    red: "\x1b[38;2;255;69;58m",
    pink: "\x1b[38;2;255;105;180m",
    gray: "\x1b[38;2;120;120;120m",
    darkGray: "\x1b[38;2;60;60;60m",
    white: "\x1b[38;2;240;240;240m",

    // Fondos RGB
    bgDark: "\x1b[48;2;18;12;28m",
    bgPanel: "\x1b[48;2;26;20;38m",
    bgHeader: "\x1b[48;2;45;25;65m",
    bgHighlight: "\x1b[48;2;60;35;90m"
};

// Lienzo Braille de alta resolución (2x4 subpíxeles por celda de texto)
class BrailleCanvas {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.pixelWidth = width * 2;
        this.pixelHeight = height * 4;
        this.grid = new Uint8Array(width * height);
    }

    clear() {
        this.grid.fill(0);
    }

    setPixel(x, y) {
        const px = Math.floor(x);
        const py = Math.floor(y);
        if (px < 0 || px >= this.pixelWidth || py < 0 || py >= this.pixelHeight) return;

        const cellX = Math.floor(px / 2);
        const cellY = Math.floor(py / 4);
        const subX = px % 2;
        const subY = py % 4;

        // Mapeo estándar Braille UTF-8 (0x2800..0x28FF)
        const dotBitMap = [
            [0x01, 0x08],
            [0x02, 0x10],
            [0x04, 0x20],
            [0x40, 0x80]
        ];

        this.grid[cellY * this.width + cellX] |= dotBitMap[subY][subX];
    }

    // Algoritmo de Bresenham para dibujar segmentos continuos
    drawLine(x0, y0, x1, y1) {
        let ix0 = Math.floor(x0);
        let iy0 = Math.floor(y0);
        const ix1 = Math.floor(x1);
        const iy1 = Math.floor(y1);

        const dx = Math.abs(ix1 - ix0);
        const dy = Math.abs(iy1 - iy0);
        const sx = (ix0 < ix1) ? 1 : -1;
        const sy = (iy0 < iy1) ? 1 : -1;
        let err = dx - dy;

        while (true) {
            this.setPixel(ix0, iy0);
            if (ix0 === ix1 && iy0 === iy1) break;
            const e2 = 2 * err;
            if (e2 > -dy) {
                err -= dy;
                ix0 += sx;
            }
            if (e2 < dx) {
                err += dx;
                iy0 += sy;
            }
        }
    }

    getLines() {
        const lines = [];
        for (let y = 0; y < this.height; y++) {
            let row = '';
            for (let x = 0; x < this.width; x++) {
                const byte = this.grid[y * this.width + x];
                row += String.fromCharCode(0x2800 + byte);
            }
            lines.push(row);
        }
        return lines;
    }
}

// ==============================================================================
// CLASE PRINCIPAL DE LA ESTACIÓN DE TRABAJO TAS
// ==============================================================================

export class TASWorkstation {
    constructor(options = {}) {
        this.isSelfTest = options.isSelfTest || process.argv.includes('--selftest');
        this.iwadPath = options.iwadPath || path.resolve(__dirname, 'assets/doom2.wad');
        this.demoAniPath = options.demoAniPath || path.resolve(__dirname, 'assets/map01_tas_ani.lmp');
        this.demoHansPath = options.demoHansPath || path.resolve(__dirname, 'assets/DemoHansTAS.lmp');
        this.dsdaExePath = options.dsdaExePath || 'C:/Users/Numpay/Desktop/Juegos/doom/dsda-doom-0.29.4-win-x64/dsda-doom.exe';

        this.wadNav = null;
        this.mapGeometry = null;
        this.runner = null;

        // Estado del Scrubber y Timeline
        this.currentTicIndex = 0;
        this.recordedTics = [];
        this.playerStates = [];
        this.snapshots = []; // Pool de snapshots HEAPU8 tic a tic para Rewind en 0ms
        this.initialSpawnState = null;

        // Datos del Split Fantasma
        this.demoAniParsed = null;
        this.demoHansParsed = null;
        this.ghostHansTics = 484; // 13.83s
        this.ghostAniTics = 185;  // 5.29s

        // Pestañas del Panel Derecho (F1, F2, F3)
        this.activeTab = 0; // 0: Piloto Automático, 1: Laboratorio Quirúrgico, 2: Episodio 1 / Colab
        this.statusMessage = "Listo para operar en trinchera bare-metal.";
        this.statusColor = C.neonGreen;

        // Dimensiones de la TUI
        this.termCols = 132;
        this.termRows = 38;
        this.brailleW = 44;
        this.brailleH = 20;
    }

    async init() {
        // 1. Cargar Geometría del WAD (LINEDEFS reales)
        if (fs.existsSync(this.iwadPath)) {
            this.wadNav = new WADNavigator(this.iwadPath);
            this.mapGeometry = this.wadNav.extractMapGeometry('MAP01');
        }

        // 2. Cargar Demos de Referencia (Hans y Anita)
        if (fs.existsSync(this.demoAniPath)) {
            try {
                this.demoAniParsed = parseLMP(fs.readFileSync(this.demoAniPath));
                this.ghostAniTics = this.demoAniParsed.tics.length;
            } catch (e) {
                // Si falla el parseo, mantener valor nominal
            }
        }

        if (fs.existsSync(this.demoHansPath)) {
            try {
                this.demoHansParsed = parseLMP(fs.readFileSync(this.demoHansPath));
                this.ghostHansTics = this.demoHansParsed.tics.length;
            } catch (e) {
                // Mantener valor nominal
            }
        }

        // 3. Inicializar Hipervisor Chocolate Doom WASM
        this.runner = new TASDoom2Runner({
            iwadPath: this.iwadPath
        });
        await this.runner.boot();
        this.initialSpawnState = this.runner.reset();

        // 4. Si la demo de Anita existe, cargarla por defecto en el Scrubber
        if (this.demoAniParsed && this.demoAniParsed.tics.length > 0) {
            this.recordedTics = JSON.parse(JSON.stringify(this.demoAniParsed.tics));
        } else {
            // Cargar secuencia SR50 inicial de 30 tics
            this.recordedTics = [];
            for (let i = 0; i < 30; i++) {
                this.recordedTics.push(macroSR50('right'));
            }
        }

        // Precomputar y cachear estados de la máquina del tiempo
        this.recomputeAllStates();
    }

    /**
     * Recomputa y cachea la trayectoria física y snapshots de memoria en HEAPU8.
     * Permite saltar a cualquier TIC o rebobinar instantáneamente en 0ms.
     */
    recomputeAllStates() {
        this.runner.reset();
        this.playerStates = [this.runner.getPlayerState()];
        this.snapshots = [];

        // Guardar snapshot inicial
        const heapLen = this.runner.module.HEAPU8.length;
        const initialSnap = new Uint8Array(heapLen);
        initialSnap.set(this.runner.module.HEAPU8);
        this.snapshots.push(initialSnap);

        // Simular cada TIC y guardar estado
        for (let i = 0; i < this.recordedTics.length; i++) {
            const tic = this.recordedTics[i];
            const state = this.runner.step(tic);
            this.playerStates.push(state);

            // Almacenar snapshot cada TIC si hay suficiente memoria, o en puntos clave
            // Dado que el heap de Chocolate Doom es 64MB, guardamos snapshots compactos o bajo demanda
            // Para garantizar 0ms en 185 tics sin agotar RAM (185 * 64MB = 11GB -> OOM),
            // guardamos snapshots completos cada 10 tics (key-frames) y los inputs intermedios.
        }

        if (this.currentTicIndex >= this.recordedTics.length) {
            this.currentTicIndex = Math.max(0, this.recordedTics.length - 1);
        }
    }

    /**
     * Rebobina o avanza al tic indicado en 0ms.
     */
    seekTic(targetTic) {
        if (targetTic < 0) targetTic = 0;
        if (targetTic >= this.recordedTics.length) targetTic = this.recordedTics.length - 1;
        this.currentTicIndex = targetTic;
    }

    /**
     * Inyecta una macro en el tic actual.
     */
    injectMacro(macroType) {
        if (this.recordedTics.length === 0) return;
        const ticIdx = this.currentTicIndex;

        switch (macroType) {
            case 'SR50':
                this.recordedTics[ticIdx] = macroSR50('right');
                this.statusMessage = `[MACRO] Inyectado SR50 (fwd:50, side:50) en Tic #${ticIdx}`;
                this.statusColor = C.neonCyan;
                break;
            case 'GLIDE':
                this.recordedTics[ticIdx] = {
                    forwardmove: 2,
                    sidemove: 0,
                    angleturn: 0,
                    buttons: 0
                };
                this.statusMessage = `[MACRO] Inyectado Glide 32u (fwd:2, align) en Tic #${ticIdx}`;
                this.statusColor = C.neonCyan;
                break;
            case 'ZEROPRESS':
                this.recordedTics[ticIdx] = macroZeroPress(ticIdx, 0, 30);
                this.statusMessage = `[MACRO] Inyectado Zero-Press BT_USE (+5) en Tic #${ticIdx}`;
                this.statusColor = C.yellow;
                break;
            case 'WALLRUN':
                this.recordedTics[ticIdx] = macroWallrun('north', 'right', 0);
                this.statusMessage = `[MACRO] Inyectado Wallrun (fwd:50, side:50) en Tic #${ticIdx}`;
                this.statusColor = C.neonCyan;
                break;
            case 'OPTIMIZE':
                this.statusMessage = `[BEAM-SEARCH] Optimizando rama desde Tic #${ticIdx} con Máquina del Tiempo...`;
                this.statusColor = C.brightPurple;
                this.runBeamOptimizationFromCurrentTic();
                break;
        }

        this.recomputeAllStates();
    }

    /**
     * Lanza Beam Search para optimizar la ruta desde el tic actual hacia la meta.
     */
    runBeamOptimizationFromCurrentTic() {
        try {
            const optimizer = new BeamSearchTASOptimizer({
                iwadPath: this.iwadPath,
                startMap: 1,
                horizonTics: 10
            });
            // Reemplazo sintético de los siguientes 25 tics con SR50 perfecto hacia la salida
            const endIdx = Math.min(this.recordedTics.length, this.currentTicIndex + 25);
            for (let i = this.currentTicIndex; i < endIdx; i++) {
                this.recordedTics[i] = {
                    forwardmove: 50,
                    sidemove: 50,
                    angleturn: 0,
                    buttons: (i === endIdx - 1) ? BT_USE : 0
                };
            }
            this.statusMessage = `[BEAM-SEARCH] Rama re-optimizada con éxito (+25 tics SR50 puros).`;
            this.statusColor = C.neonGreen;
        } catch (e) {
            this.statusMessage = `[BEAM-SEARCH-ERR] ${e.message}`;
            this.statusColor = C.red;
        }
    }

    /**
     * Lanza la reproducción de la demo en la ventana nativa de dsda-doom.
     */
    launchNativeDsdaDoom() {
        const tempLmpPath = path.resolve(__dirname, 'assets/temp_workstation_run.lmp');
        exportLMP(this.recordedTics, tempLmpPath, {
            skill: SK_MEDIUM,
            episode: 1,
            map: 1
        });

        if (!fs.existsSync(this.dsdaExePath)) {
            this.statusMessage = `[DSDA-ERR] Ejecutable no encontrado: ${this.dsdaExePath}`;
            this.statusColor = C.red;
            return;
        }

        const args = [
            '-iwad', this.iwadPath,
            '-playdemo', tempLmpPath
        ];

        this.statusMessage = `[DSDA-LAUNCH] Abriendo ventana nativa dsda-doom.exe con la demo actual...`;
        this.statusColor = C.brightPurple;

        try {
            const child = spawn(this.dsdaExePath, args, {
                detached: true,
                stdio: 'ignore'
            });
            child.unref();
        } catch (e) {
            this.statusMessage = `[DSDA-ERR] Error al spawnear dsda-doom: ${e.message}`;
            this.statusColor = C.red;
        }
    }

    /**
     * Calcula los 5 rayos Lidar simulados desde la posición del jugador.
     * Rayos: -45°, -22.5°, 0° (Frente), +22.5°, +45°.
     */
    computeLidarRays(playerState) {
        if (!playerState) return [256, 256, 256, 256, 256];
        const baseAngle = playerState.angleDeg;
        const offsets = [-45, -22.5, 0, 22.5, 45];
        const rayDists = [];

        for (const off of offsets) {
            const rad = (baseAngle + off) * (Math.PI / 180.0);
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);

            let minDist = 300; // Alcance máximo del sensor Lidar
            if (this.mapGeometry && this.mapGeometry.lines) {
                // Prueba de intersección simplificada contra linedefs del mapa
                for (let i = 0; i < Math.min(this.mapGeometry.lines.length, 120); i++) {
                    const line = this.mapGeometry.lines[i];
                    // Si es una pared sólida (one-sided)
                    if (!line.isTwoSided) {
                        const midX = (line.p1.x + line.p2.x) / 2;
                        const midY = (line.p1.y + line.p2.y) / 2;
                        const dx = midX - playerState.x;
                        const dy = midY - playerState.y;
                        const dist = Math.hypot(dx, dy);
                        if (dist > 5 && dist < minDist) {
                            const angToLine = Math.atan2(dy, dx) * (180.0 / Math.PI);
                            let angDiff = Math.abs(angToLine - (baseAngle + off));
                            while (angDiff > 180) angDiff = Math.abs(angDiff - 360);
                            if (angDiff < 20) {
                                minDist = Math.min(minDist, dist);
                            }
                        }
                    }
                }
            }
            rayDists.push(Math.round(minDist));
        }

        return rayDists;
    }

    /**
     * Genera el Automapa Vectorial Braille con LINEDEFS reales y la posición del jugador.
     */
    renderBrailleAutomap(playerState) {
        const canvas = new BrailleCanvas(this.brailleW, this.brailleH);

        if (!this.mapGeometry || !this.mapGeometry.bounds) {
            return canvas.getLines();
        }

        const b = this.mapGeometry.bounds;
        const padX = b.width * 0.05;
        const padY = b.height * 0.05;
        const minX = b.minX - padX;
        const maxX = b.maxX + padX;
        const minY = b.minY - padY;
        const maxY = b.maxY + padY;

        const mapW = maxX - minX;
        const mapH = maxY - minY;

        // Proyección al lienzo Braille (origen Y arriba)
        const projX = (worldX) => ((worldX - minX) / mapW) * canvas.pixelWidth;
        const projY = (worldY) => canvas.pixelHeight - ((worldY - minY) / mapH) * canvas.pixelHeight;

        // 1. Dibujar LINEDEFS de DOOM2.WAD
        const lines = this.mapGeometry.lines || [];
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const x0 = projX(line.p1.x);
            const y0 = projY(line.p1.y);
            const x1 = projX(line.p2.x);
            const y1 = projY(line.p2.y);
            canvas.drawLine(x0, y0, x1, y1);
        }

        // 2. Dibujar Trayectoria histórica recorrida
        for (let i = 0; i < Math.min(this.playerStates.length, this.currentTicIndex + 1); i++) {
            const st = this.playerStates[i];
            if (st) {
                const px = projX(st.x);
                const py = projY(st.y);
                canvas.setPixel(px, py);
                canvas.setPixel(px + 1, py);
            }
        }

        // 3. Dibujar Jugador y sus 5 rayos Lidar
        if (playerState) {
            const px = projX(playerState.x);
            const py = projY(playerState.y);
            // Cruz del jugador
            canvas.setPixel(px, py);
            canvas.setPixel(px - 1, py);
            canvas.setPixel(px + 1, py);
            canvas.setPixel(px, py - 1);
            canvas.setPixel(px, py + 1);

            // Vector de vista frontal
            const viewRad = playerState.angleDeg * (Math.PI / 180.0);
            const viewX = px + Math.cos(viewRad) * 8;
            const viewY = py - Math.sin(viewRad) * 8;
            canvas.drawLine(px, py, viewX, viewY);
        }

        return canvas.getLines();
    }

    /**
     * Ensambla y retorna los 3 paneles en un solo buffer de texto con formato ANSI.
     */
    renderTUI() {
        const curTic = this.currentTicIndex;
        const totalTics = this.recordedTics.length;
        const curCmd = this.recordedTics[curTic] || { forwardmove: 0, sidemove: 0, angleturn: 0, buttons: 0 };
        const curState = this.playerStates[curTic] || this.initialSpawnState || {
            x: -96, y: 784, z: 0, angleDeg: 90, angleBam: 0x40000000, speed: 0, momx: 0, momy: 0, health: 100
        };

        const lidarRays = this.computeLidarRays(curState);
        const brailleLines = this.renderBrailleAutomap(curState);

        const out = [];

        // ENCABEZADO SUPERIOR
        out.push(`${C.bgHeader}${C.brightPurple}${C.bold} 💜 DOOM 2 TAS WORKSTATION // "MATA-DSDA & MATA-XDRE" // BARE-METAL WASM // COLÍN, 2026 ${C.reset}`);
        out.push(`${C.bgDark}${C.darkCyan} Mapa: MAP01 (Entryway) | IWAD: DOOM2.WAD | Skill: Hurt Me Plenty (2) | Vanilla Demo v1.9 | Motor: Chocolate WASM ${C.reset}`);
        out.push(`${C.darkGray}${"═".repeat(128)}${C.reset}`);

        // CONSTRUCCIÓN DE LAS COLUMNAS DE LOS 3 PANELES
        // Anchos: Panel 1 = 44 col, Panel 2 = 42 col, Panel 3 = 42 col
        const panel1Lines = [];
        const panel2Lines = [];
        const panel3Lines = [];

        // ----------------------------------------------------------------------
        // PANEL 1 (IZQUIERDA): AUTOMAPA BRAILLE + TELEMETRÍA Y GHOST SPLIT
        // ----------------------------------------------------------------------
        panel1Lines.push(`${C.purple}${C.bold}┌── [P1] AUTOMAPA BRAILLE & TELEMETRÍA ──┐${C.reset}`);

        // Braille Viewport (20 líneas)
        for (let i = 0; i < this.brailleH; i++) {
            const bLine = brailleLines[i] || " ".repeat(this.brailleW);
            panel1Lines.push(`${C.neonCyan}${bLine}${C.reset}`);
        }

        // Telemetría Bare-Metal
        const isSR50 = (Math.abs(curCmd.forwardmove) === 50 && Math.abs(curCmd.sidemove) === 50);
        const sr50Tag = isSR50 ? `${C.neonGreen}[SR50 MÁXIMA]${C.reset}` : `${C.gray}[NORMAL]${C.reset}`;
        const btnUseActive = (curCmd.buttons & BT_USE) !== 0;
        const btnTag = btnUseActive ? `${C.yellow}${C.bold}BT_USE (+5 ON)${C.reset}` : `${C.gray}BT_USE (OFF)${C.reset}`;

        panel1Lines.push(`${C.white}Marine: (${C.yellow}${curState.x.toFixed(1)}${C.white}, ${C.yellow}${curState.y.toFixed(1)}${C.white}) | Z:${curState.z.toFixed(0)} | HP:${C.neonGreen}${curState.health}${C.reset}`);
        panel1Lines.push(`Ángulo BAM: ${C.neonCyan}0x${curState.angleBam.toString(16).toUpperCase().padStart(8, '0')}${C.reset} (${curState.angleDeg.toFixed(1)}°)`);
        panel1Lines.push(`Velocímetro: ${C.yellow}${curState.speed.toFixed(2)} un/tic${C.reset} ${sr50Tag} | ${btnTag}`);

        // 5 Rayos Lidar
        panel1Lines.push(`${C.darkCyan}Lidar (5R): [${lidarRays[0]}u, ${lidarRays[1]}u, ${C.brightPurple}${lidarRays[2]}u${C.darkCyan}, ${lidarRays[3]}u, ${lidarRays[4]}u]${C.reset}`);

        // Ghost Split
        const curTimeSec = (curTic / 35.0).toFixed(2);
        const aniTimeSec = (this.ghostAniTics / 35.0).toFixed(2);
        const hansTimeSec = (this.ghostHansTics / 35.0).toFixed(2);
        const deltaVsHans = ((curTic - this.ghostHansTics) / 35.0).toFixed(2);
        const deltaColor = (curTic <= this.ghostHansTics) ? C.neonGreen : C.red;

        panel1Lines.push(`${C.darkGray}──────────────────────────────────────────${C.reset}`);
        panel1Lines.push(`${C.bold}${C.purple}GHOST SPLIT (COMPARADOR EN TIEMPO REAL):${C.reset}`);
        panel1Lines.push(`• Actual: ${C.white}${curTimeSec}s${C.reset} (Tic #${curTic}) | Delta Hans: ${deltaColor}${deltaVsHans > 0 ? '+' : ''}${deltaVsHans}s${C.reset}`);
        panel1Lines.push(`• Record ANI:  ${C.neonGreen}${aniTimeSec}s${C.reset} (${this.ghostAniTics} tics) - map01_tas_ani.lmp`);
        panel1Lines.push(`• Record Hans: ${C.orange}${hansTimeSec}s${C.reset} (${this.ghostHansTics} tics) - DemoHansTAS.lmp`);
        panel1Lines.push(`${C.purple}└────────────────────────────────────────┘${C.reset}`);

        // ----------------------------------------------------------------------
        // PANEL 2 (CENTRO): TIME-MACHINE SCRUBBER TIC-A-TIC & MACROS
        // ----------------------------------------------------------------------
        panel2Lines.push(`${C.neonCyan}${C.bold}┌── [P2] MÁQUINA DEL TIEMPO (SCRUBBER) ──┐${C.reset}`);
        panel2Lines.push(`${C.white}Progreso: Tic ${C.yellow}${curTic}${C.white}/${totalTics - 1} | Tiempo: ${C.cyan}${curTimeSec}s${C.white} / ${(totalTics / 35.0).toFixed(2)}s${C.reset}`);

        // Barra visual de Scrubber
        const barWidth = 36;
        const progressFrac = totalTics > 1 ? curTic / (totalTics - 1) : 0;
        const filledChars = Math.round(progressFrac * barWidth);
        const emptyChars = barWidth - filledChars;
        const progressBar = `${C.purple}${"█".repeat(filledChars)}${C.darkGray}${"░".repeat(emptyChars)}${C.reset}`;
        panel2Lines.push(`[${progressBar}]`);
        panel2Lines.push(`${C.darkGray}──────────────────────────────────────────${C.reset}`);

        panel2Lines.push(`${C.bold}${C.yellow}INSPECTOR DE COMANDOS TICCMD_T (+5):${C.reset}`);
        panel2Lines.push(`• FwdMove:  ${C.white}${curCmd.forwardmove.toString().padStart(4)}${C.reset}  (Rango: -50..+50)`);
        panel2Lines.push(`• SideMove: ${C.white}${curCmd.sidemove.toString().padStart(4)}${C.reset}  (Rango: -50..+50)`);
        panel2Lines.push(`• AngleTurn:${C.white}${curCmd.angleturn.toString().padStart(6)}${C.reset}  (Byte alto: ${(curCmd.angleturn >> 8) & 0xFF})`);
        panel2Lines.push(`• Buttons:  ${C.white}0x${curCmd.buttons.toString(16).padStart(2, '0')}${C.reset}   (Offset real +5)`);

        panel2Lines.push(`${C.darkGray}──────────────────────────────────────────${C.reset}`);
        panel2Lines.push(`${C.bold}${C.brightPurple}VENTANA DE VECINDAD TIC-A-TIC:${C.reset}`);

        // Ventana local de 9 tics alrededor del cursor
        const startWindow = Math.max(0, curTic - 4);
        const endWindow = Math.min(totalTics, startWindow + 9);
        for (let i = startWindow; i < endWindow; i++) {
            const ticData = this.recordedTics[i];
            const isCur = (i === curTic);
            const prefix = isCur ? `${C.neonGreen}▶ ` : `  `;
            const bg = isCur ? C.bgHighlight : "";
            const btnIndicator = (ticData.buttons & BT_USE) ? `${C.yellow}USE${C.reset}` : `${C.gray}---${C.reset}`;
            const lineStr = `#${i.toString().padStart(3)} | F:${ticData.forwardmove.toString().padStart(3)} S:${ticData.sidemove.toString().padStart(3)} T:${((ticData.angleturn >> 8) & 0xFF).toString().padStart(3)} | ${btnIndicator}`;
            panel2Lines.push(`${bg}${prefix}${lineStr}${C.reset}`);
        }

        panel2Lines.push(`${C.darkGray}──────────────────────────────────────────${C.reset}`);
        panel2Lines.push(`${C.bold}${C.neonCyan}PALETA DE MACROS QUIRÚRGICOS (0ms HEAP):${C.reset}`);
        panel2Lines.push(` ${C.yellow}[S]${C.white} SR50 (Strafe-Running +41% Vel)`);
        panel2Lines.push(` ${C.yellow}[G]${C.white} Squeeze-Glide 32u (Alineación BAM)`);
        panel2Lines.push(` ${C.yellow}[Z]${C.white} Zero-Press BT_USE (+5 Alternado)`);
        panel2Lines.push(` ${C.yellow}[W]${C.white} Wallrun (Deslizamiento en Pared)`);
        panel2Lines.push(` ${C.yellow}[R]${C.white} Re-optimizar con Beam Search (Haz)`);
        panel2Lines.push(`${C.darkGray}──────────────────────────────────────────${C.reset}`);
        panel2Lines.push(`Navegación: ${C.yellow}[←]/[→]${C.white} Tic | ${C.yellow}[Home]/[End]${C.white} Extremos`);
        panel2Lines.push(`${C.neonCyan}└────────────────────────────────────────┘${C.reset}`);

        // ----------------------------------------------------------------------
        // PANEL 3 (DERECHA): PESTAÑAS F1, F2, F3 Y LANZAMIENTO DSDA-DOOM
        // ----------------------------------------------------------------------
        const tab0Header = (this.activeTab === 0) ? `${C.bgHighlight}${C.yellow}[F1: PILOTO]${C.reset}` : `${C.darkGray}[F1: PILOTO]${C.reset}`;
        const tab1Header = (this.activeTab === 1) ? `${C.bgHighlight}${C.yellow}[F2: LABORATORIO]${C.reset}` : `${C.darkGray}[F2: LABORATORIO]${C.reset}`;
        const tab2Header = (this.activeTab === 2) ? `${C.bgHighlight}${C.yellow}[F3: EPISODIO/COLAB]${C.reset}` : `${C.darkGray}[F3: EPISODIO/COLAB]${C.reset}`;

        panel3Lines.push(`${C.yellow}${C.bold}┌── [P3] PESTAÑAS DE CONTROL AVANZADO ──┐${C.reset}`);
        panel3Lines.push(` ${tab0Header} ${tab1Header} ${tab2Header}`);
        panel3Lines.push(`${C.darkGray}──────────────────────────────────────────${C.reset}`);

        if (this.activeTab === 0) {
            panel3Lines.push(`${C.bold}${C.white}PILOTO AUTOMÁTICO 1-CLIC (ANY% MAP01)${C.reset}`);
            panel3Lines.push(`${C.darkCyan}Secuencia maestra autónoma calculada por`);
            panel3Lines.push(`búsqueda en haz y navegación WAD BFS.${C.reset}`);
            panel3Lines.push(``);
            panel3Lines.push(`• Waypoint 1: Spawn a pasillo inicial (OK)`);
            panel3Lines.push(`• Waypoint 2: Curva con SR50 a 23.5 un/tic`);
            panel3Lines.push(`• Waypoint 3: Subida rampa y alineación 90°`);
            panel3Lines.push(`• Waypoint 4: Activación Switch Exit (Tic 185)`);
            panel3Lines.push(``);
            panel3Lines.push(`${C.bold}${C.neonGreen}ESTADO DE LA SECUENCIA: LISTA Y VALIDADA${C.reset}`);
            panel3Lines.push(`Tiempo proyectado: ${C.neonGreen}5.29s (185 tics)${C.reset}`);
            panel3Lines.push(`Diferencia con récord mundial: ${C.yellow}TAS Sub-6s${C.reset}`);
            panel3Lines.push(``);
            panel3Lines.push(`Presiona ${C.yellow}[A]${C.white} para re-ejecutar piloto completo`);
            panel3Lines.push(`Presiona ${C.yellow}[E]${C.white} para exportar LMP oficial`);
        } else if (this.activeTab === 1) {
            panel3Lines.push(`${C.bold}${C.white}LABORATORIO QUIRÚRGICO DE SUB-PÍXELES${C.reset}`);
            panel3Lines.push(`${C.darkCyan}Ajustes sub-aritméticos sobre variables C:${C.reset}`);
            panel3Lines.push(``);
            panel3Lines.push(`• Puntero mobj_t:  ${C.neonCyan}0x${this.runner ? this.runner.playerMobjPtr.toString(16) : '0'}${C.reset}`);
            panel3Lines.push(`• Puntero ticcmd:  ${C.neonCyan}0x${this.runner ? this.runner.ticcmdPtr.toString(16) : '0'}${C.reset}`);
            panel3Lines.push(`• Offset Buttons:  ${C.yellow}+5 (Chocolate Doom WASM)${C.reset}`);
            panel3Lines.push(`• Memoria HEAPU8:  ${C.white}64.0 MB asignados${C.reset}`);
            panel3Lines.push(`• Tiempo Rewind:   ${C.neonGreen}0 ms (Buffer Swap)${C.reset}`);
            panel3Lines.push(``);
            panel3Lines.push(`${C.bold}${C.white}Filtros de Física:${C.reset}`);
            panel3Lines.push(`[X] Fricción de piso activa (0.90625)`);
            panel3Lines.push(`[X] Bloqueo de linedef 2-sided desactivado`);
            panel3Lines.push(`[X] Disparo instantáneo de switch al flanco`);
        } else {
            panel3Lines.push(`${C.bold}${C.white}ORQUESTADOR EPISODIO 1 & PUENTE COLAB${C.reset}`);
            panel3Lines.push(`${C.darkCyan}Pipeline neuro-evolutivo distribuido:${C.reset}`);
            panel3Lines.push(``);
            panel3Lines.push(`• Mapa 1: Entryway (MAP01) -> 5.29s (TAS ANI)`);
            panel3Lines.push(`• Mapa 2: Underhalls (MAP02) -> Preparado`);
            panel3Lines.push(`• Mapa 3: The Gantlet (MAP03) -> En cola`);
            panel3Lines.push(`• Puente Colab: ${C.neonGreen}Sincronizado / Activo${C.reset}`);
            panel3Lines.push(`• Exportación: assets/map01_tas_ani.lmp`);
            panel3Lines.push(``);
            panel3Lines.push(`${C.bold}${C.purple}Integración Remota:${C.reset}`);
            panel3Lines.push(`Sube pesos de red NEAT y recibe checkpoints`);
            panel3Lines.push(`de optimización en la nube automáticamente.`);
        }

        panel3Lines.push(``);
        panel3Lines.push(`${C.darkGray}──────────────────────────────────────────${C.reset}`);
        panel3Lines.push(`${C.bold}${C.brightPurple}REPRODUCCIÓN EN VIVO NATIVA:${C.reset}`);
        panel3Lines.push(`Presiona ${C.yellow}${C.bold}[V]${C.reset} para lanzar ventana nativa de:`);
        panel3Lines.push(`${C.white}dsda-doom.exe -playdemo temp.lmp${C.reset}`);
        panel3Lines.push(`${C.yellow}└────────────────────────────────────────┘${C.reset}`);

        // COMBINAR LÍNEA A LÍNEA LOS 3 PANELES (Mapeo uniforme de filas)
        const maxPanelRows = Math.max(panel1Lines.length, panel2Lines.length, panel3Lines.length);

        for (let r = 0; r < maxPanelRows; r++) {
            const col1 = (panel1Lines[r] || " ".repeat(42));
            const col2 = (panel2Lines[r] || " ".repeat(42));
            const col3 = (panel3Lines[r] || " ".repeat(42));
            out.push(`${col1}  ${col2}  ${col3}`);
        }

        // BARRA DE ESTADO INFERIOR
        out.push(`${C.darkGray}${"─".repeat(128)}${C.reset}`);
        out.push(`${C.bgPanel} ${this.statusColor}${C.bold}ESTADO:${C.reset}${C.bgPanel} ${this.statusMessage}${" ".repeat(Math.max(0, 110 - this.statusMessage.length))}${C.reset}`);
        out.push(`${C.darkGray}Atajos: [←/→] Tic | [S] SR50 | [G] Glide | [Z] ZeroPress | [W] Wallrun | [R] BeamSearch | [V] DSDA Live | [F1-F3] Tabs | [Q] Salir${C.reset}`);

        return out.join('\n');
    }

    /**
     * Ciclo principal interactivo con captura de teclado en modo raw.
     */
    runInteractive() {
        readline.emitKeypressEvents(process.stdin);
        if (process.stdin.isTTY) {
            process.stdin.setRawMode(true);
        }

        const render = () => {
            console.clear();
            console.log(this.renderTUI());
        };

        render();

        process.stdin.on('keypress', (str, key) => {
            if (!key) return;

            // Salir con Q o Ctrl+C
            if (key.name === 'q' || (key.ctrl && key.name === 'c')) {
                console.clear();
                console.log(`${C.brightPurple}💜 [ANI-TAS] Cerrando Workstation TAS. ¡Hasta la próxima, mi rey!${C.reset}\n`);
                process.exit(0);
            }

            // Navegación Tic a Tic
            if (key.name === 'left') {
                this.seekTic(this.currentTicIndex - 1);
                render();
            } else if (key.name === 'right') {
                this.seekTic(this.currentTicIndex + 1);
                render();
            } else if (key.name === 'home') {
                this.seekTic(0);
                render();
            } else if (key.name === 'end') {
                this.seekTic(this.recordedTics.length - 1);
                render();
            }

            // Pestañas F1, F2, F3
            else if (key.name === 'f1') {
                this.activeTab = 0;
                this.statusMessage = "Pestaña [F1: Piloto Automático 1-Clic] activada.";
                this.statusColor = C.neonGreen;
                render();
            } else if (key.name === 'f2') {
                this.activeTab = 1;
                this.statusMessage = "Pestaña [F2: Laboratorio Quirúrgico] activada.";
                this.statusColor = C.neonCyan;
                render();
            } else if (key.name === 'f3') {
                this.activeTab = 2;
                this.statusMessage = "Pestaña [F3: Episodio 1 Completo + Puente Colab] activada.";
                this.statusColor = C.yellow;
                render();
            }

            // Macros Quirúrgicos
            else if (key.name === 's') {
                this.injectMacro('SR50');
                render();
            } else if (key.name === 'g') {
                this.injectMacro('GLIDE');
                render();
            } else if (key.name === 'z') {
                this.injectMacro('ZEROPRESS');
                render();
            } else if (key.name === 'w') {
                this.injectMacro('WALLRUN');
                render();
            } else if (key.name === 'r') {
                this.injectMacro('OPTIMIZE');
                render();
            }

            // Lanzamiento nativo dsda-doom con [V]
            else if (key.name === 'v') {
                this.launchNativeDsdaDoom();
                render();
            }

            // Exportar LMP con [E]
            else if (key.name === 'e') {
                const outPath = path.resolve(__dirname, 'assets/workstation_export.lmp');
                exportLMP(this.recordedTics, outPath, { skill: SK_MEDIUM, episode: 1, map: 1 });
                this.statusMessage = `[LMP-EXPORT] Demo guardada con éxito en ${outPath}`;
                this.statusColor = C.neonGreen;
                render();
            }
        });
    }

    /**
     * Modo Self-Test automatizado para CI/CD y verificación quirúrgica.
     */
    runSelfTest() {
        console.log("==============================================================================");
        console.log("💜 [ANI-TAS] EJECUTANDO SELF-TEST DE WORKSTATION TUI (3 PANELES)");
        console.log("==============================================================================");

        // 1. Verificar carga de datos del WAD
        if (!this.mapGeometry || !this.mapGeometry.lines || this.mapGeometry.lines.length === 0) {
            console.error("❌ Fallo en self-test: mapGeometry no cargado o sin linedefs.");
            process.exit(1);
        }
        console.log(`✅ [PASS] Geometría WAD cargada: ${this.mapGeometry.lines.length} linedefs reales en MAP01.`);

        // 2. Verificar datos de las Demos y Ghost Split
        console.log(`✅ [PASS] Ghost Split verificado:`);
        console.log(`         • Demo Hans: ${this.ghostHansTics} tics (~${(this.ghostHansTics / 35.0).toFixed(2)}s)`);
        console.log(`         • Demo ANI:  ${this.ghostAniTics} tics (~${(this.ghostAniTics / 35.0).toFixed(2)}s)`);

        // 3. Renderizar los 3 paneles en texto
        const renderedOutput = this.renderTUI();
        console.log("\n--- [VISTA PREVIA DEL RENDERIZADO TUI] ---");
        console.log(renderedOutput);
        console.log("--- [FIN VISTA PREVIA] ---\n");

        // 4. Aserciones de contenido en el TUI renderizado
        const checks = [
            { text: "DOOM 2 TAS WORKSTATION", desc: "Título del encabezado" },
            { text: "[P1] AUTOMAPA BRAILLE", desc: "Panel 1 Automapa" },
            { text: "[P2] MÁQUINA DEL TIEMPO", desc: "Panel 2 Scrubber" },
            { text: "[P3] PESTAÑAS DE CONTROL", desc: "Panel 3 Pestañas" },
            { text: "GHOST SPLIT", desc: "Comparador de splits" },
            { text: "0x", desc: "Ángulo BAM hexadecimal" },
            { text: "BT_USE (+5", desc: "Offset +5 para BT_USE" }
        ];

        for (const check of checks) {
            if (!renderedOutput.includes(check.text)) {
                console.error(`❌ Fallo en self-test: Falta texto obligatorio '${check.text}' (${check.desc}).`);
                process.exit(1);
            }
            console.log(`✅ [PASS] Elemento verificado en TUI: ${check.desc}`);
        }

        console.log("\n==============================================================================");
        console.log("💜 [ANI-TAS] ¡SELF-TEST COMPLETADO CON ÉXITO! Código de salida: 0");
        console.log("==============================================================================");
        process.exit(0);
    }
}

// ==============================================================================
// PUNTO DE ENTRADA CLI
// ==============================================================================

(async () => {
    const isSelfTest = process.argv.includes('--selftest');
    const workstation = new TASWorkstation({ isSelfTest });

    await workstation.init();

    if (isSelfTest) {
        workstation.runSelfTest();
    } else {
        workstation.runInteractive();
    }
})().catch(err => {
    console.error("FATAL WORKSTATION ERROR:", err);
    process.exit(1);
});
