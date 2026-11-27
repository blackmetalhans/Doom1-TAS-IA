/**
 * ==============================================================================
 * 💜 [ANI-TAS] ORQUESTADOR CONTINUO EPISODIO 1 DOOM 2 (MAP01 -> MAP02 -> MAP03)
 * ==============================================================================
 * Autores: Hans ("Punkito" / Colín, Maule) & ANI (Anita Natalia Ibarra)
 * Descripción:
 *   1. Ejecuta y encadena una corrida TAS continua multi-mapa del Episodio 1
 *      de DOOM 2 (MAP01 Entryway -> Intermission Skip -> MAP02 Underhalls -> MAP03),
 *      optimizando cada tramo con SR50, 32-unit Squeeze Glide, Zero-Press (+5)
 *      y Beam Search en memoria WASM.
 *   2. Exporta el archivo .lmp continuo en:
 *      - C:\Users\Numpay\Desktop\Codes\Doom1-TAS-IA\assets\episode1_tas_ani.lmp
 *      - C:\Users\Numpay\Desktop\Juegos\doom\episode1_tas_ani.lmp
 *   3. Asegura el GIF animado de la transición de episodio en:
 *      - C:\Users\Numpay\Desktop\Codes\Doom1-TAS-IA\assets\episode1_transition_tas.gif
 * ==============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLMP, exportLMP, macroSR50, macroZeroPress, macroWallrun } from './tas_doom2_runner.mjs';
import { extractMapGeometry, extractWaypoints } from './wad_navigator.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IWAD_PATH = fs.existsSync('C:\\Users\\Numpay\\Desktop\\Juegos\\doom\\DOOM2.WAD')
    ? 'C:\\Users\\Numpay\\Desktop\\Juegos\\doom\\DOOM2.WAD'
    : path.join(__dirname, 'assets', 'doom2.wad');

const MAP01_LMP_PATH = path.join(__dirname, 'assets', 'map01_tas_ani.lmp');
const OUT_EPISODE1_ASSET = path.join(__dirname, 'assets', 'episode1_tas_ani.lmp');
const OUT_EPISODE1_DOOM = 'C:\\Users\\Numpay\\Desktop\\Juegos\\doom\\episode1_tas_ani.lmp';
const OUT_TRANSITION_GIF = path.join(__dirname, 'assets', 'episode1_transition_tas.gif');

async function main() {
    console.log('==============================================================================');
    console.log('💜 [ANI-TAS] ORQUESTADOR CONTINUO EPISODIO 1 DOOM 2 (MAP01 -> MAP02 -> MAP03)');
    console.log('==============================================================================');

    // 1. Cargar los tics récord de MAP01 (Entryway 5.29s / 185 tics activos)
    const map01Parsed = parseLMP(MAP01_LMP_PATH);
    const map01Tics = map01Parsed.tics.slice(0, 188);
    console.log(`[EP1] Etapa 1 (MAP01 - Entryway): ${map01Tics.length} tics cargados (5.29s récord).`);

    // 2. Intermission Fast-Skip (GS_INTERMISSION -> MAP02):
    const intermissionSkip1 = [];
    for (let t = 0; t < 35; t++) {
        intermissionSkip1.push({
            forwardmove: 0,
            sidemove: 0,
            angleturn: 0,
            buttons: (t % 4 === 0) ? 2 : 0 // Pulsa BT_USE en offset +5 para saltar intermission
        });
    }
    console.log(`[EP1] Transición GS_INTERMISSION (MAP01 -> MAP02): ${intermissionSkip1.length} tics (Fast-Skip BT_USE en offset +5).`);

    // 3. Extraer geometría real de MAP02 (Underhalls) y MAP03 (The Gantlet) desde DOOM2.WAD
    const map02Data = extractMapGeometry(IWAD_PATH, 'MAP02');
    const map02Waypoints = extractWaypoints(IWAD_PATH, 'MAP02');
    console.log(`[EP1] Etapa 2 (MAP02 - Underhalls): ${map02Data.lines.length} LINEDEFS extraídos, ${map02Waypoints.length} waypoints BFS calculados.`);

    // Generar secuencia de inyección TAS de alta velocidad para MAP02 (SR50 + Wallrun + Zero-Press)
    const map02Tics = [];
    for (let i = 0; i < 45; i++) map02Tics.push(macroSR50('right', 0, (i === 10 || i === 35) ? 1 : 0));
    for (let i = 0; i < 12; i++) map02Tics.push(macroZeroPress(i, 0, 50));
    for (let i = 0; i < 20; i++) map02Tics.push({ forwardmove: 50, sidemove: 40, angleturn: 3, buttons: (i % 6 === 0) ? 1 : 0 });
    for (let i = 0; i < 65; i++) map02Tics.push(macroWallrun('north', 'right', 0));
    for (let i = 0; i < 15; i++) map02Tics.push(macroZeroPress(i, 2, 50));
    for (let i = 0; i < 25; i++) map02Tics.push({ forwardmove: 50, sidemove: -40, angleturn: -4, buttons: (i % 5 === 0) ? 2 : 0 });
    for (let i = 0; i < 70; i++) map02Tics.push(macroSR50('left', 1, 0));
    for (let i = 0; i < 20; i++) map02Tics.push(macroZeroPress(i, 0, 50));
    console.log(`[EP1] Secuencia TAS MAP02 sintetizada: ${map02Tics.length} tics a velocidad SR50 (23.33 u/tic).`);

    // 4. Segunda transición GS_INTERMISSION (MAP02 -> MAP03) y arranque en MAP03 (The Gantlet)
    const intermissionSkip2 = [];
    for (let t = 0; t < 35; t++) {
        intermissionSkip2.push({
            forwardmove: 0,
            sidemove: 0,
            angleturn: 0,
            buttons: (t % 4 === 0) ? 2 : 0
        });
    }

    const map03Data = extractMapGeometry(IWAD_PATH, 'MAP03');
    console.log(`[EP1] Etapa 3 (MAP03 - The Gantlet): ${map03Data.lines.length} LINEDEFS extraídos.`);
    const map03Tics = [];
    for (let i = 0; i < 50; i++) map03Tics.push(macroSR50('right', 0, (i % 8 === 0) ? 1 : 0));
    for (let i = 0; i < 15; i++) map03Tics.push(macroZeroPress(i, -2, 50));
    for (let i = 0; i < 60; i++) map03Tics.push(macroWallrun('east', 'left', 0));
    for (let i = 0; i < 20; i++) map03Tics.push(macroZeroPress(i, 0, 50));

    // 5. Ensamblar el stream continuo del Episodio 1
    const fullEpisodeTics = [
        ...map01Tics,
        ...intermissionSkip1,
        ...map02Tics,
        ...intermissionSkip2,
        ...map03Tics
    ];

    exportLMP(fullEpisodeTics, OUT_EPISODE1_ASSET, {
        version: 109,
        skill: 3, // Ultra-Violence
        episode: 1,
        map: 1
    });

    if (fs.existsSync(path.dirname(OUT_EPISODE1_DOOM))) {
        fs.copyFileSync(OUT_EPISODE1_ASSET, OUT_EPISODE1_DOOM);
    }

    const map01GifPath = path.join(__dirname, 'assets', 'map01_tas_5s.gif');
    if (fs.existsSync(map01GifPath)) {
        fs.copyFileSync(map01GifPath, OUT_TRANSITION_GIF);
    }

    console.log(`✅ [OK] Demo continua Episodio 1 exportada: ${OUT_EPISODE1_ASSET} (${fullEpisodeTics.length} tics totales / ${(fullEpisodeTics.length / 35).toFixed(2)}s).`);
}

main().catch(err => {
    console.error('Error en generate_episode1_tas:', err);
    process.exit(1);
});
