import fs from 'fs';
import path from 'path';
import createDoomModule from './doom_wasm_loader.mjs';

/**
 * ==============================================================================
 * MOTOR DE BÚSQUEDA EN HAZ / MÁQUINA DEL TIEMPO (BEAM SEARCH TAS OPTIMIZER)
 * Chocolate Doom WASM Memory Rollout & LMP Demo Exporter
 * Desarrollado para Hans (Colín, 2026) // Cero dependencias pesadas, Bare-Metal
 * ==============================================================================
 */

export class BeamSearchTASOptimizer {
    constructor(options = {}) {
        this.iwadName = options.iwadName || (fs.existsSync('./assets/doom2.wad') ? 'doom2.wad' : 'doom1.wad');
        this.iwadPath = options.iwadPath || path.resolve(`./assets/${this.iwadName}`);
        this.skill = options.skill !== undefined ? options.skill : 2; // sk_medium = 2, sk_hard = 3
        this.episode = options.episode || 1;
        this.startMap = options.startMap || 1;
        this.horizonTics = options.horizonTics || 25; // 25 tics de horizonte recedente (~0.71 seg)

        this.module = null;
        this.playerMobjPtr = 0;
        this.ticcmdPtr = 0;
        this.totalReplay = []; // Array de { forwardmove, sidemove, angleturn, buttons }

        // Memoria fija prealocada para Beam Search (Pool de 2 buffers de 64MB: Cero GC)
        this.checkpointBuffer = null;
        this.bestBranchBuffer = null;

        // Waypoints por mapa
        this.mapWaypoints = {
            // Doom 1 - E1M1: Hangar (Ruta Any% limpia)
            'doom1_E1M1': [
                { x: 1056, y: -3300, desc: "Avanzar al umbral norte", useAction: false },
                { x: 1200, y: -3200, desc: "Giro rampa derecha", useAction: false },
                { x: 1600, y: -3200, desc: "Pasillo superior este", useAction: false },
                { x: 2200, y: -3328, desc: "Corredor hacia zig-zag", useAction: false },
                { x: 2880, y: -3328, desc: "Puerta cuarto de switch", useAction: true },
                { x: 2816, y: -3840, desc: "Exit Switch E1M1", useAction: true }
            ],
            // Doom 2 - MAP01: Entryway (Ruta óptima Any%)
            'doom2_MAP01': [
                { x: -96, y: 920, desc: "Avanzar desde spawn", useAction: false },
                { x: 120, y: 1024, desc: "Corredor este", useAction: false },
                { x: 540, y: 960, desc: "Subida rampa de salida", useAction: false },
                { x: 672, y: 608, desc: "Exit Switch MAP01", useAction: true }
            ]
        };

        this.currentWaypoints = [];
        this.currentWaypointIdx = 0;
        this.currentMap = this.startMap;
        this.isCommercial = this.iwadName.toLowerCase().includes('doom2');
    }

    /**
     * Inicializa el motor Chocolate Doom en WebAssembly y monta el IWAD
     */
    async boot() {
        console.log(`[TAS-BEAM] Inicializando Chocolate Doom WASM decapitado...`);
        console.log(`[TAS-BEAM] IWAD seleccionado: ${this.iwadName} (${this.isCommercial ? 'Doom 2 Commercial' : 'Doom 1 Shareware/Registered'})`);

        if (!fs.existsSync(this.iwadPath)) {
            throw new Error(`[ERR_VFS] IWAD no encontrado en: ${this.iwadPath}`);
        }

        this.module = await createDoomModule({
            noInitialRun: true,
            print: () => {},
            printErr: (msg) => {
                if (process.env.DEBUG_DOOM) console.error(`[DOOM-ENGINE] ${msg}`);
            }
        });

        // Montar IWAD en el VFS virtual de Emscripten en la raíz
        const wadBuffer = fs.readFileSync(this.iwadPath);
        this.module.FS.writeFile(`/${this.iwadName}`, new Uint8Array(wadBuffer));

        // Inicialización C sin video ni sonido
        this.module._init_headless_doom();
        this.module._start_tas_map();

        // Asentar spawn del jugador
        for (let i = 0; i < 200; i++) {
            this.module._run_single_tic();
            this.playerMobjPtr = this.module._get_player_mobj_pointer();
            if (this.playerMobjPtr !== 0) {
                this.module._run_single_tic();
                break;
            }
        }

        if (this.playerMobjPtr === 0) {
            throw new Error("[ERR_SPAWN] El motor no instanció mobj_t para el jugador.");
        }

        this.ticcmdPtr = this.module._get_ticcmd_pointer();

        // Pre-alocar pool de 2 buffers fijos del tamaño exacto del Heap de WASM (64 MB)
        const heapLen = this.module.HEAPU8.length;
        console.log(`[TAS-BEAM] Prealocando pool de 2 buffers de simulación (${(heapLen / (1024 * 1024)).toFixed(1)} MB c/u)...`);
        this.checkpointBuffer = new Uint8Array(heapLen);
        this.bestBranchBuffer = new Uint8Array(heapLen);

        // Configurar waypoints del mapa inicial
        const key = this.isCommercial ? `doom2_MAP0${this.currentMap}` : `doom1_E${this.episode}M${this.currentMap}`;
        this.currentWaypoints = this.mapWaypoints[key] || this.mapWaypoints['doom1_E1M1'];
        this.currentWaypointIdx = 0;

        console.log(`[TAS-BEAM] Boot completado con éxito. Spawn Player 1: 0x${this.playerMobjPtr.toString(16)} | ticcmd: 0x${this.ticcmdPtr.toString(16)}`);
    }

    /**
     * Lee la posición y física del marine directamente desde HEAP32
     */
    getPlayerState() {
        const ptr32 = this.playerMobjPtr / 4;
        const x = this.module.HEAP32[ptr32 + 3] / 65536.0;
        const y = this.module.HEAP32[ptr32 + 4] / 65536.0;
        const z = this.module.HEAP32[ptr32 + 5] / 65536.0;
        const angleBam = this.module.HEAP32[ptr32 + 8] >>> 0;
        const angleDeg = (angleBam / 4294967296.0) * 360.0;
        const momx = this.module.HEAP32[ptr32 + 18] / 65536.0;
        const momy = this.module.HEAP32[ptr32 + 19] / 65536.0;
        const speed = Math.hypot(momx, momy);
        const health = this.module.HEAP32[ptr32 + 27];

        return { x, y, z, angleBam, angleDeg, momx, momy, speed, health };
    }

    /**
     * Inyecta ticcmd_t en memoria C (offsets validados en d_ticcmd.h)
     */
    writeTicCmd(forwardmove, sidemove, angleturn, buttons = 0) {
        const ptr = this.ticcmdPtr;
        const dv = new DataView(this.module.HEAPU8.buffer);
        dv.setInt8(ptr + 0, forwardmove);
        dv.setInt8(ptr + 1, sidemove);
        dv.setInt16(ptr + 2, angleturn, true);
        dv.setUint8(ptr + 4, 0); // chatchar
        dv.setUint8(ptr + 5, buttons); // buttons (BT_USE = 2, BT_ATTACK = 1)
        dv.setUint8(ptr + 6, 0); // consistancy
    }

    /**
     * Genera un conjunto de candidatos de maniobras de haz (Beam Candidates)
     * optimizados para SR50 (+41% de velocidad), SR40 y alineación trigonométrica.
     */
    generateBeamCandidates(playerState, target) {
        const dx = target.x - playerState.x;
        const dy = target.y - playerState.y;
        const targetAngleRad = Math.atan2(dy, dx);
        let targetAngleDeg = targetAngleRad * (180.0 / Math.PI);
        if (targetAngleDeg < 0) targetAngleDeg += 360.0;

        const dist = Math.hypot(dx, dy);
        const candidates = [];

        // Maniobras base con SR50 / SR40 y giros trigonométricos
        const configs = [
            // SR50 a la Derecha (velocidad ~23.5 un/tic, empuje desfasado -45° respecto a la vista)
            // Por ende, la vista debe apuntar targetAngle + 45°
            { name: "SR50_R", fwd: 50, side: 50, angleOffset: +45.0 },
            { name: "SR50_R_wall1", fwd: 50, side: 50, angleOffset: +40.0 },
            { name: "SR50_R_wall2", fwd: 50, side: 50, angleOffset: +50.0 },

            // SR50 a la Izquierda (velocidad ~23.5 un/tic, empuje desfasado +45° respecto a la vista)
            // Por ende, la vista debe apuntar targetAngle - 45°
            { name: "SR50_L", fwd: 50, side: -50, angleOffset: -45.0 },
            { name: "SR50_L_wall1", fwd: 50, side: -50, angleOffset: -40.0 },
            { name: "SR50_L_wall2", fwd: 50, side: -50, angleOffset: -50.0 },

            // SR40 derecha e izquierda (más maniobrable en pasillos angostos)
            { name: "SR40_R", fwd: 50, side: 40, angleOffset: +38.6 },
            { name: "SR40_L", fwd: 50, side: -40, angleOffset: -38.6 },

            // Avance frontal puro
            { name: "STRAIGHT", fwd: 50, side: 0, angleOffset: 0.0 }
        ];

        for (const cfg of configs) {
            let desiredDeg = targetAngleDeg + cfg.angleOffset;
            while (desiredDeg < 0) desiredDeg += 360.0;
            while (desiredDeg >= 360.0) desiredDeg -= 360.0;

            const desiredBam = Math.floor((desiredDeg / 360.0) * 4294967296.0);
            const deltaBam = (desiredBam - playerState.angleBam) | 0;
            const angleturn = (deltaBam >> 16) & 0xFF00; // Truncado a byte alto para compatibilidad LMP Vanilla

            const buttons = (dist <= 120.0 && target.useAction) ? 2 : 0; // BT_USE si está cerca de puerta/switch

            candidates.push({
                name: cfg.name,
                fwd: cfg.fwd,
                side: cfg.side,
                angleturn: angleturn,
                buttons: buttons
            });
        }

        return candidates;
    }

    /**
     * Evalúa una maniobra candidata a lo largo de un horizonte recedente de K tics
     */
    evaluateRollout(candidate, horizonTics, initialDist, target) {
        let sumSpeed = 0;
        let finalState = null;
        let waypointReached = false;

        for (let t = 0; t < horizonTics; t++) {
            // Inyectar comando en memoria WASM
            this.writeTicCmd(candidate.fwd, candidate.side, (t === 0 ? candidate.angleturn : 0), candidate.buttons);
            this.module._run_single_tic();

            const st = this.getPlayerState();
            sumSpeed += st.speed;
            finalState = st;

            const curDist = Math.hypot(target.x - st.x, target.y - st.y);
            if (curDist <= 64.0) {
                waypointReached = true;
                break;
            }
        }

        const avgSpeed = sumSpeed / horizonTics;
        const curDist = Math.hypot(target.x - finalState.x, target.y - finalState.y);
        const distReduction = initialDist - curDist;

        // Función de Fitness TAS:
        // 1. Reducción de distancia (máxima prioridad)
        // 2. Velocidad media sostenida (SR50 > 21 unidades/tic)
        // 3. Gran bonificación por waypoint alcanzado
        // 4. Penalización severa por choque o velocidad nula
        let score = (distReduction * 3.0) + (avgSpeed * 2.0);

        if (avgSpeed < 3.0) {
            score -= 500.0; // Penalización por atasco contra muro
        }

        if (waypointReached) {
            score += 2000.0;
        }

        return { score, finalState, avgSpeed, distReduction, waypointReached };
    }

    /**
     * Búsqueda en haz / Horizonte Recedente para optimizar la demo hacia la meta
     */
    async optimizeRun(maxTics = 35 * 30) {
        console.log(`\n============================================================`);
        console.log(`[TAS-BEAM] INICIANDO OPTIMIZADOR POR MÁQUINA DEL TIEMPO`);
        console.log(`[TAS-BEAM] Horizonte: ${this.horizonTics} tics | Máximo tiempo: ${maxTics} tics`);
        console.log(`============================================================\n`);

        let totalTics = 0;
        this.totalReplay = [];

        while (totalTics < maxTics && this.currentWaypointIdx < this.currentWaypoints.length) {
            const target = this.currentWaypoints[this.currentWaypointIdx];
            const startState = this.getPlayerState();
            const initialDist = Math.hypot(target.x - startState.x, target.y - startState.y);

            // Guardar estado de la máquina del tiempo (Rewind Checkpoint)
            this.checkpointBuffer.set(this.module.HEAPU8);

            // Generar abanico de candidatos
            const candidates = this.generateBeamCandidates(startState, target);
            let bestScore = -Infinity;
            let bestCandidate = null;
            let bestAvgSpeed = 0;
            let bestDistRed = 0;

            for (const cand of candidates) {
                // Rebobinar simulación al punto de bifurcación
                this.module.HEAPU8.set(this.checkpointBuffer);

                const res = this.evaluateRollout(cand, this.horizonTics, initialDist, target);

                if (res.score > bestScore) {
                    bestScore = res.score;
                    bestCandidate = cand;
                    bestAvgSpeed = res.avgSpeed;
                    bestDistRed = res.distReduction;
                    // Guardar snapshot de la mejor rama
                    this.bestBranchBuffer.set(this.module.HEAPU8);
                }
            }

            // Consolidar la rama ganadora en la simulación oficial
            this.module.HEAPU8.set(this.bestBranchBuffer);

            // Registrar los tics en el replay TAS
            for (let t = 0; t < this.horizonTics; t++) {
                this.totalReplay.push({
                    forwardmove: bestCandidate.fwd,
                    sidemove: bestCandidate.side,
                    angleturn: (t === 0 ? bestCandidate.angleturn : 0),
                    buttons: bestCandidate.buttons
                });
            }

            totalTics += this.horizonTics;
            const endState = this.getPlayerState();
            const remainingDist = Math.hypot(target.x - endState.x, target.y - endState.y);

            console.log(`[TIC ${totalTics.toString().padStart(4)}] Maniobra: ${bestCandidate.name.padEnd(12)} | Vel: ${bestAvgSpeed.toFixed(2).padStart(5)} un/tic | Delta: ${bestDistRed.toFixed(1).padStart(5)} | Restante: ${remainingDist.toFixed(1)} -> Wpt ${this.currentWaypointIdx}: ${target.desc}`);

            // Verificar si alcanzamos el waypoint actual
            if (remainingDist <= 90.0) {
                console.log(`>>> [WAYPOINT ${this.currentWaypointIdx} ALCANZADO] ${target.desc} en TIC ${totalTics}!`);
                this.currentWaypointIdx++;
            }
        }

        console.log(`\n============================================================`);
        console.log(`[TAS-BEAM] RECORRIDO COMPLETADO EN ${totalTics} TICS (${(totalTics / 35.0).toFixed(2)} seg)`);
        console.log(`[TAS-BEAM] Total tics generados en demo: ${this.totalReplay.length}`);
        console.log(`============================================================\n`);

        return this.totalReplay;
    }

    /**
     * Realiza la transición rápida de intermisión (GS_INTERMISSION -> siguiente mapa)
     * Pulsando BT_USE de forma alternada durante 15 tics.
     */
    skipIntermission() {
        console.log(`[TAS-BEAM] Acelerando pantalla de intermisión con flancos de BT_USE...`);
        for (let t = 0; t < 16; t++) {
            const btn = (t % 2 === 1) ? 2 : 0; // Flancos positivos de USE
            this.writeTicCmd(0, 0, 0, btn);
            this.module._run_single_tic();

            this.totalReplay.push({
                forwardmove: 0,
                sidemove: 0,
                angleturn: 0,
                buttons: btn
            });
        }
        console.log(`[TAS-BEAM] Transición de mapa procesada. Siguiente mapa activo.`);
    }

    /**
     * Exporta el archivo `.lmp` nativo compatible con Chocolate Doom / Vanilla Doom / DSDA-Doom
     */
    exportLMP(outputPath) {
        console.log(`[TAS-BEAM] Exportando demo nativa Vanilla LMP a: ${outputPath}`);

        // Encabezado Vanilla Doom 1.9 (13 bytes)
        // Byte 0: version (109 = 0x6D)
        // Byte 1: skill (0..4)
        // Byte 2: episode (1)
        // Byte 3: map (1)
        // Byte 4: deathmatch (0)
        // Byte 5: respawnparm (0)
        // Byte 6: fastparm (0)
        // Byte 7: nomonsters (0)
        // Byte 8: consoleplayer (0)
        // Bytes 9-12: playeringame[0..3] (1, 0, 0, 0)
        const header = Buffer.from([
            109,                // v1.9
            this.skill,         // gameskill
            this.episode,       // gameepisode
            this.startMap,      // gamemap
            0, 0, 0, 0,         // deathmatch, respawn, fast, nomonsters
            0,                  // consoleplayer
            1, 0, 0, 0          // playeringame[0..3]
        ]);

        // Cuerpo: 4 bytes por cada tic (forwardmove, sidemove, angleturn_byte, buttons)
        const ticCount = this.totalReplay.length;
        const body = Buffer.alloc(ticCount * 4);

        for (let i = 0; i < ticCount; i++) {
            const cmd = this.totalReplay[i];
            const offset = i * 4;
            body.writeInt8(Math.max(-50, Math.min(50, cmd.forwardmove)), offset + 0);
            body.writeInt8(Math.max(-50, Math.min(50, cmd.sidemove)), offset + 1);
            body.writeUInt8((cmd.angleturn >> 8) & 0xFF, offset + 2);
            body.writeUInt8(cmd.buttons & 0xFF, offset + 3);
        }

        // Marcador final de demo Vanilla: 0x80
        const footer = Buffer.from([0x80]);

        const lmpBuffer = Buffer.concat([header, body, footer]);
        fs.writeFileSync(outputPath, lmpBuffer);

        console.log(`[TAS-BEAM] Archivo LMP generado con éxito. Tamaño total: ${lmpBuffer.length} bytes (${ticCount} tics grabados).`);
        return outputPath;
    }
}

// Punto de entrada si se ejecuta directamente desde Node
async function main() {
    const optimizer = new BeamSearchTASOptimizer({
        horizonTics: 20
    });

    await optimizer.boot();
    await optimizer.optimizeRun(35 * 12); // Optimizar hasta 12 segundos

    const lmpPath = path.resolve('./beam_search_run.lmp');
    optimizer.exportLMP(lmpPath);
}

if (process.argv[1] && process.argv[1].endsWith('beam_search_tas.mjs')) {
    main().catch(console.error);
}

export default BeamSearchTASOptimizer;
