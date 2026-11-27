import fs from 'fs';
import { TASHost } from './tas_host.mjs';

// Función para escribir un archivo BMP sin dependencias
function saveBMP(filename, width, height, rgbData) {
    const fileSize = 54 + width * height * 3;
    const buffer = Buffer.alloc(fileSize);

    // --- File Header (14 bytes) ---
    buffer.write('BM', 0);                 // Signature
    buffer.writeUInt32LE(fileSize, 2);     // File size
    buffer.writeUInt32LE(0, 6);            // Reserved
    buffer.writeUInt32LE(54, 10);          // Pixel offset

    // --- Info Header (40 bytes) ---
    buffer.writeUInt32LE(40, 14);          // Header size
    buffer.writeInt32LE(width, 18);        // Width
    buffer.writeInt32LE(-height, 22);      // Height (negativo = top-down)
    buffer.writeUInt16LE(1, 26);           // Planes
    buffer.writeUInt16LE(24, 28);          // BPP (24 bit RGB)
    buffer.writeUInt32LE(0, 30);           // Compression
    buffer.writeUInt32LE(width * height * 3, 34); // Image size
    buffer.writeInt32LE(2835, 38);         // X pixels per meter
    buffer.writeInt32LE(2835, 42);         // Y pixels per meter
    buffer.writeUInt32LE(0, 46);           // Colors used
    buffer.writeUInt32LE(0, 50);           // Important colors

    // Escribir Píxeles (BGR en lugar de RGB para Bitmap)
    let offset = 54;
    for (let i = 0; i < rgbData.length; i += 3) {
        buffer[offset++] = rgbData[i + 2]; // B
        buffer[offset++] = rgbData[i + 1]; // G
        buffer[offset++] = rgbData[i + 0]; // R
    }

    fs.writeFileSync(filename, buffer);
    console.log(`[+] Captura guardada como: ${filename}`);
}

async function capture() {
    console.log("[+] Inicializando Host WASM...");
    const host = new TASHost();
    await host.boot();
    host.reset();

    // Avanzar 100 TICs para no capturar solo la pantalla negra inicial
    console.log("[+] Avanzando la física 100 frames...");
    for(let i = 0; i < 100; i++) {
        host.runSingleTic();
    }

    const Module = host.module;
    if (typeof Module._get_screen_buffer !== 'function') {
        console.error("[-] ERROR: El WASM actual no tiene los hooks de la Fase 9.");
        console.error("[-] ¡Asegúrate de ejecutar 'ninja -C build' en tu shell con emsdk antes de sacar capturas!");
        process.exit(1);
    }

    const screenPtr = Module._get_screen_buffer();
    const playpalPtr = Module._get_playpal_pointer();
    const memory = Module.HEAPU8;

    const width = 320;
    const height = 200;
    const rgbData = new Uint8Array(width * height * 3);

    let outIdx = 0;
    for (let i = 0; i < width * height; i++) {
        const colorIndex = memory[screenPtr + i];
        const palOffset = playpalPtr + (colorIndex * 3);
        
        rgbData[outIdx++] = memory[palOffset + 0]; // R
        rgbData[outIdx++] = memory[palOffset + 1]; // G
        rgbData[outIdx++] = memory[palOffset + 2]; // B
    }

    saveBMP('screenshot.bmp', width, height, rgbData);
    
    // Matar proceso limpio
    host.close();
    process.exit(0);
}

capture().catch(err => console.error(err));
