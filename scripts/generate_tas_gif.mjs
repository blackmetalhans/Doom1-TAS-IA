import fs from 'fs';
import path from 'path';
import createDoomModule from '../doom_wasm_loader.mjs';
import { parseLMP } from '../tas_doom2_runner.mjs';

/**
 * ==============================================================================
 * GENERADOR DE GIFS TAS REALES DESDE FRAMEBUFFER CHOCOLATE DOOM WASM
 * Codificador nativo GIF89a en JavaScript Puro (Zero Dependencies)
 * Desarrollado para Hans (Colín, 2026) // Cero dependencias pesadas
 * ==============================================================================
 */

/**
 * Codificador LZW para GIF89a (8-bit color indexado)
 */
class GifLzwEncoder {
    constructor(minCodeSize = 8) {
        this.minCodeSize = minCodeSize;
        this.clearCode = 1 << minCodeSize;
        this.eofCode = this.clearCode + 1;
        this.reset();
    }

    reset() {
        this.codeSize = this.minCodeSize + 1;
        this.maxCode = 1 << this.codeSize;
        this.nextCode = this.eofCode + 1;
        this.dictionary = new Map();
        for (let i = 0; i < this.clearCode; i++) {
            this.dictionary.set(String.fromCharCode(i), i);
        }
    }

    encode(pixels) {
        this.reset();
        const output = [];
        let curBitAccum = 0;
        let curBitCount = 0;

        const writeCode = (code) => {
            curBitAccum |= (code << curBitCount);
            curBitCount += this.codeSize;
            while (curBitCount >= 8) {
                output.push(curBitAccum & 0xFF);
                curBitAccum >>= 8;
                curBitCount -= 8;
            }
        };

        // Código de reinicio inicial obligatorio
        writeCode(this.clearCode);

        let currentPattern = '';
        for (let i = 0; i < pixels.length; i++) {
            const char = String.fromCharCode(pixels[i]);
            const combined = currentPattern + char;

            if (this.dictionary.has(combined)) {
                currentPattern = combined;
            } else {
                writeCode(this.dictionary.get(currentPattern));

                if (this.nextCode < 4096) {
                    this.dictionary.set(combined, this.nextCode++);
                    if (this.nextCode > this.maxCode && this.codeSize < 12) {
                        this.codeSize++;
                        this.maxCode = 1 << this.codeSize;
                    }
                } else {
                    writeCode(this.clearCode);
                    this.reset();
                }

                currentPattern = char;
            }
        }

        if (currentPattern.length > 0) {
            writeCode(this.dictionary.get(currentPattern));
        }

        writeCode(this.eofCode);

        // Volcar bits residuales
        if (curBitCount > 0) {
            output.push(curBitAccum & 0xFF);
        }

        // Empaquetar en sub-bloques GIF (máx 255 bytes por bloque)
        const blockedOutput = [];
        let offset = 0;
        while (offset < output.length) {
            const chunkSize = Math.min(255, output.length - offset);
            blockedOutput.push(chunkSize);
            for (let j = 0; j < chunkSize; j++) {
                blockedOutput.push(output[offset + j]);
            }
            offset += chunkSize;
        }
        blockedOutput.push(0); // Bloque terminador

        return Buffer.from(blockedOutput);
    }
}

/**
 * Constructor de archivo GIF89a animado multi-frame
 */
class AnimatedGifBuilder {
    constructor(width, height, globalPalette) {
        this.width = width;
        this.height = height;
        this.palette = globalPalette; // Buffer de 768 bytes (256 colores * RGB)
        this.frames = [];
    }

    addFrame(pixelBuffer, delayCentiseconds = 6) {
        this.frames.push({
            pixels: pixelBuffer,
            delay: delayCentiseconds
        });
    }

    build() {
        const parts = [];

        // 1. Header GIF89a (6 bytes)
        parts.push(Buffer.from('GIF89a', 'ascii'));

        // 2. Logical Screen Descriptor (7 bytes)
        const lsd = Buffer.alloc(7);
        lsd.writeUInt16LE(this.width, 0);
        lsd.writeUInt16LE(this.height, 2);
        // Flags: Global Color Table Present (0x80), Color Res 8 bits (0x70), Sort flag (0), GCT Size 256 (0x07) -> 0xF7
        lsd.writeUInt8(0xF7, 4);
        lsd.writeUInt8(0, 5); // Background color index
        lsd.writeUInt8(0, 6); // Pixel aspect ratio
        parts.push(lsd);

        // 3. Global Color Table (768 bytes)
        parts.push(this.palette);

        // 4. Netscape 2.0 Loop Extension (bucle infinito: 19 bytes)
        const appExt = Buffer.from([
            0x21, 0xFF, 0x0B, // Extension introducer, Application extension, 11 bytes
            0x4E, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2E, 0x30, // "NETSCAPE2.0"
            0x03, 0x01, 0x00, 0x00, // Sub-block data (loop count: 0 = infinito)
            0x00 // Terminator
        ]);
        parts.push(appExt);

        const encoder = new GifLzwEncoder(8);

        // 5. Grabar cada Frame
        for (let i = 0; i < this.frames.length; i++) {
            const frame = this.frames[i];

            // Graphic Control Extension (8 bytes)
            const gce = Buffer.alloc(8);
            gce.writeUInt8(0x21, 0); // Extension introducer
            gce.writeUInt8(0xF9, 1); // Graphic control label
            gce.writeUInt8(0x04, 2); // Block size: 4
            gce.writeUInt8(0x00, 3); // Reserved, disposal method = 0, user input = 0, transparent = 0
            gce.writeUInt16LE(frame.delay, 4); // Delay en centésimas de segundo
            gce.writeUInt8(0, 6); // Transparent color index
            gce.writeUInt8(0, 7); // Block terminator
            parts.push(gce);

            // Image Descriptor (10 bytes)
            const id = Buffer.alloc(10);
            id.writeUInt8(0x2C, 0); // Image Separator ','
            id.writeUInt16LE(0, 1); // Left
            id.writeUInt16LE(0, 3); // Top
            id.writeUInt16LE(this.width, 5); // Width
            id.writeUInt16LE(this.height, 7); // Height
            id.writeUInt8(0x00, 9); // Flags (sin local color table)
            parts.push(id);

            // LZW Minimum Code Size
            parts.push(Buffer.from([0x08]));

            // LZW Compressed Pixel Data
            const compressed = encoder.encode(frame.pixels);
            parts.push(compressed);
        }

        // 6. GIF Trailer (1 byte: 0x3B = ';')
        parts.push(Buffer.from([0x3B]));

        return Buffer.concat(parts);
    }
}

/**
 * Generador de imágenes para el radar HUD táctico
 */
function renderRadarFrame(state, historyTrail, width = 320, height = 200) {
    const frame = Buffer.alloc(width * height, 0); // Índice 0 = negro

    const toScreen = (mapX, mapY) => {
        // Centro de MAP01 de Doom 2 aprox: x=450, y=1100
        const scale = 0.12;
        const cx = width / 2;
        const cy = height / 2;
        const sx = Math.round(cx + (mapX - 450) * scale);
        const sy = Math.round(cy - (mapY - 1100) * scale);
        return { x: sx, y: sy };
    };

    const setPixel = (x, y, colorIdx) => {
        if (x >= 0 && x < width && y >= 0 && y < height) {
            frame[y * width + x] = colorIdx;
        }
    };

    // Dibujar cuadrícula tenue (índice 4 = gris oscuro)
    for (let x = 0; x < width; x += 32) {
        for (let y = 0; y < height; y++) setPixel(x, y, 4);
    }
    for (let y = 0; y < height; y += 32) {
        for (let x = 0; x < width; x++) setPixel(x, y, 4);
    }

    // Dibujar estela histórica (índice 176 = rojo/magenta)
    for (const pt of historyTrail) {
        const p = toScreen(pt.x, pt.y);
        setPixel(p.x, p.y, 176);
        setPixel(p.x + 1, p.y, 176);
    }

    // Dibujar Marine (índice 112 = verde brillante)
    const m = toScreen(state.x, state.y);
    for (let dx = -2; dx <= 2; dx++) {
        for (let dy = -2; dy <= 2; dy++) {
            setPixel(m.x + dx, m.y + dy, 112);
        }
    }

    // Dibujar vector de dirección del Marine (índice 208 = cian)
    const rad = state.angleDeg * (Math.PI / 180.0);
    for (let step = 1; step <= 10; step++) {
        const px = Math.round(m.x + Math.cos(rad) * step);
        const py = Math.round(m.y - Math.sin(rad) * step);
        setPixel(px, py, 208);
    }

    // Dibujar Waypoint final de salida MAP01 (992, 1216) (índice 231 = amarillo oro)
    const exitP = toScreen(992, 1216);
    for (let dx = -3; dx <= 3; dx++) {
        for (let dy = -3; dy <= 3; dy++) {
            setPixel(exitP.x + dx, exitP.y + dy, 231);
        }
    }

    return frame;
}

function parseArgs(argv) {
    const args = {
        iwad: './assets/doom2.wad',
        lmp: './assets/map01_tas_ani.lmp',
        outGif: './assets/map01_tas_5s.gif',
        outRadar: './assets/tas_radar_hud.gif',
        episode: 1,
        map: 1
    };
    for (let i = 0; i < argv.length; i++) {
        const k = argv[i];
        const v = argv[i + 1];
        if (k === '--iwad' && v) { args.iwad = v; i++; }
        else if (k === '--lmp' && v) { args.lmp = v; i++; }
        else if (k === '--out-gif' && v) { args.outGif = v; i++; }
        else if (k === '--out-radar' && v) { args.outRadar = v; i++; }
        else if (k === '--episode' && v) { args.episode = parseInt(v, 10) || 1; i++; }
        else if (k === '--map' && v) { args.map = parseInt(v, 10) || 1; i++; }
    }
    return args;
}

async function main() {
    console.log("==============================================================================");
    console.log("💜 [ANI-TAS] GENERADOR DE GIFS ANIMADOS DE DOOM DESDE FRAMEBUFFER WASM");
    console.log("==============================================================================");

    const cli = parseArgs(process.argv.slice(2));
    const iwadPath = path.resolve(cli.iwad);
    const lmpPath = path.resolve(cli.lmp);
    const outGifGameplay = path.resolve(cli.outGif);
    const outGifRadar = path.resolve(cli.outRadar);
    const iwadBase = path.basename(iwadPath).toLowerCase();
    const vfsWadName = iwadBase.includes('doom1') || iwadBase.includes('freedoom1') ? '/doom1.wad' : '/doom2.wad';

    if (!fs.existsSync(iwadPath)) {
        throw new Error(`[ERR] IWAD no encontrado en: ${iwadPath}`);
    }
    if (!fs.existsSync(lmpPath)) {
        throw new Error(`[ERR] Demo LMP no encontrada en: ${lmpPath}`);
    }

    console.log(`[GIF] IWAD: ${iwadPath} (VFS: ${vfsWadName})`);
    console.log(`[GIF] Leyendo demo LMP: ${lmpPath}`);
    const { header, tics } = parseLMP(lmpPath);
    console.log(`[GIF] Demo cargada: ${tics.length} tics (~${(tics.length / 35.0).toFixed(2)} segundos)`);

    console.log("[GIF] Arrancando Chocolate Doom WASM decapitado...");
    const Module = await createDoomModule({
        noInitialRun: true,
        print: () => {},
        printErr: (msg) => {
            if (process.env.DEBUG_DOOM) console.error(`[DOOM] ${msg}`);
        }
    });

    const wadBytes = fs.readFileSync(iwadPath);
    Module.FS.writeFile(vfsWadName, new Uint8Array(wadBytes));

    Module._init_headless_doom();
    if (cli.episode === 1 && cli.map === 1) {
        Module._start_tas_map();
    } else if (typeof Module._start_tas_episode_map === 'function') {
        Module._start_tas_episode_map(2, cli.episode, cli.map);
    } else {
        Module._start_tas_map();
    }

    // Sincronizar spawn
    let playerMobjPtr = 0;
    for (let i = 0; i < 200; i++) {
        Module._run_single_tic();
        playerMobjPtr = Module._get_player_mobj_pointer();
        if (playerMobjPtr !== 0) {
            Module._run_single_tic();
            break;
        }
    }

    if (!playerMobjPtr) {
        throw new Error("No se pudo instanciar el jugador en Chocolate Doom WASM.");
    }

    const ticcmdPtr = Module._get_ticcmd_pointer();
    const playpalPtr = Module._get_playpal_pointer();
    let hasScreenBuffer = false;
    let screenPtr = 0;
    try {
        screenPtr = Module._get_screen_buffer();
        hasScreenBuffer = screenPtr !== 0;
    } catch (e) {
        console.warn(`[GIF] ⚠️ _get_screen_buffer() no disponible en este binario WASM (${e.message}). Generando solo Radar HUD.`);
    }
    const dataView = new DataView(Module.HEAPU8.buffer);

    console.log(`[GIF] Punteros obtenidos:`);
    console.log(`      playerMobj: 0x${playerMobjPtr.toString(16)}`);
    console.log(`      screenBuf:  ${hasScreenBuffer ? '0x' + screenPtr.toString(16) + ' (320x200 bytes)' : 'NO DISPONIBLE (solo Radar)'}`);
    console.log(`      playpal:    0x${playpalPtr.toString(16)} (768 bytes RGB)`);

    // Extraer paleta PLAYPAL de 768 bytes directamente del heap
    const globalPalette = Buffer.from(Module.HEAPU8.subarray(playpalPtr, playpalPtr + 768));

    const width = 320;
    const height = 200;
    const frameSize = width * height;

    const gifGameplay = new AnimatedGifBuilder(width, height, globalPalette);
    const gifRadar = new AnimatedGifBuilder(width, height, globalPalette);

    const historyTrail = [];

    console.log(`[GIF] Simulando ${tics.length} tics y capturando frames cada 2 tics (~17.5 fps)...`);

    for (let i = 0; i < tics.length; i++) {
        const tic = tics[i];

        // Inyectar ticcmd_t en memoria C
        dataView.setInt8(ticcmdPtr + 0, tic.forwardmove);
        dataView.setInt8(ticcmdPtr + 1, tic.sidemove);
        dataView.setInt16(ticcmdPtr + 2, tic.angleturn, true);
        dataView.setUint8(ticcmdPtr + 5, tic.buttons); // Offset real +5

        Module._run_single_tic();

        // Leer estado del marine
        const x = dataView.getInt32(playerMobjPtr + 12, true) / 65536.0;
        const y = dataView.getInt32(playerMobjPtr + 16, true) / 65536.0;
        const angleBam = dataView.getUint32(playerMobjPtr + 32, true);
        const angleDeg = (angleBam / 4294967296.0) * 360.0;
        const state = { x, y, angleDeg };
        historyTrail.push({ x, y });

        // Capturar frame cada 2 tics para tamaño óptimo (~6 centésimas de delay = 17.5 fps)
        if (i % 2 === 0 || i === tics.length - 1) {
            // 1. Invocar renderizador 3D + STBAR en C si está disponible en el binario WASM
            if (hasScreenBuffer) {
                try {
                    const currentScreenPtr = Module._get_screen_buffer();
                    const screenPixels = Buffer.from(Module.HEAPU8.subarray(currentScreenPtr, currentScreenPtr + frameSize));
                    gifGameplay.addFrame(screenPixels, 6);
                } catch {
                    hasScreenBuffer = false;
                }
            }

            // 2. Radar HUD Frame
            const radarPixels = renderRadarFrame(state, historyTrail, width, height);
            gifRadar.addFrame(radarPixels, 6);
        }
    }

    if (gifGameplay.frames.length > 0) {
        console.log(`[GIF] Codificando GIF de Gameplay (${gifGameplay.frames.length} frames)...`);
        const bufGameplay = gifGameplay.build();
        fs.writeFileSync(outGifGameplay, bufGameplay);
        console.log(`✅ [OK] Gameplay GIF guardado: ${outGifGameplay} (${(bufGameplay.length / 1024).toFixed(1)} KB)`);
    } else {
        console.log(`ℹ️ [GIF] Gameplay GIF omitido (solo Radar HUD generado).`);
    }

    console.log(`[GIF] Codificando GIF de Radar Táctico (${gifRadar.frames.length} frames)...`);
    const bufRadar = gifRadar.build();
    fs.writeFileSync(outGifRadar, bufRadar);
    console.log(`✅ [OK] Radar GIF guardado: ${outGifRadar} (${(bufRadar.length / 1024).toFixed(1)} KB)`);

    console.log("==============================================================================");
    console.log("💜 [ANI-TAS] GENERACIÓN DE GIFS COMPLETADA EXITOSAMENTE");
    console.log("==============================================================================");
}

main().catch(err => {
    console.error("FATAL ERROR EN GENERADOR GIF:", err);
    process.exit(1);
});
