import fs from 'fs';
import path from 'path';
import createDoomModule from './build/src/chocolate-doom.js';

async function testSR50() {
    const Module = await createDoomModule({
        noInitialRun: true,
        print: () => {},
        printErr: () => {}
    });

    const iwadPath = path.resolve('./assets/doom1.wad');
    Module.FS.writeFile('/doom1.wad', fs.readFileSync(iwadPath));

    Module._init_headless_doom();
    Module._start_tas_map();

    let playerMobjPtr = 0;
    for (let i = 0; i < 200; i++) {
        Module._run_single_tic();
        playerMobjPtr = Module._get_player_mobj_pointer();
        if (playerMobjPtr !== 0) break;
    }

    const ticcmdPtr = Module._get_ticcmd_pointer();
    const view = new DataView(Module.HEAPU8.buffer);
    const ptr32 = playerMobjPtr / 4;

    // Guardar snapshot inicial
    const initialSnapshot = new Uint8Array(Module.HEAPU8);

    console.log("=== TEST DE FÍSICA CORREGIDO: RECTO VS SR50 ===");
    console.log(`ticcmdPtr: 0x${ticcmdPtr.toString(16)}`);

    // Test 1: Recto puro (forwardmove=50, sidemove=0)
    for (let t = 0; t < 20; t++) {
        view.setInt8(ticcmdPtr + 0, 50);
        view.setInt8(ticcmdPtr + 1, 0);
        view.setInt16(ticcmdPtr + 2, 0, true);
        view.setUint8(ticcmdPtr + 4, 0);
        view.setUint8(ticcmdPtr + 5, 0);
        Module._run_single_tic();
        const momx = Module.HEAP32[ptr32 + 18] / 65536.0;
        const momy = Module.HEAP32[ptr32 + 19] / 65536.0;
        const speed = Math.hypot(momx, momy);
        if (t === 19) console.log(`Recto Tic ${t}: momx=${momx.toFixed(2)}, momy=${momy.toFixed(2)}, speed=${speed.toFixed(2)} unidades/tic`);
    }

    // Restaurar estado inicial con loadState (Time Machine)
    Module.HEAPU8.set(initialSnapshot);

    // Test 2: SR50 hacia adelante-derecha (forwardmove=50, sidemove=50)
    for (let t = 0; t < 20; t++) {
        view.setInt8(ticcmdPtr + 0, 50);
        view.setInt8(ticcmdPtr + 1, 50);
        view.setInt16(ticcmdPtr + 2, 0, true);
        view.setUint8(ticcmdPtr + 4, 0);
        view.setUint8(ticcmdPtr + 5, 0);
        Module._run_single_tic();
        const momx = Module.HEAP32[ptr32 + 18] / 65536.0;
        const momy = Module.HEAP32[ptr32 + 19] / 65536.0;
        const speed = Math.hypot(momx, momy);
        if (t === 19) console.log(`SR50 Tic ${t}: momx=${momx.toFixed(2)}, momy=${momy.toFixed(2)}, speed=${speed.toFixed(2)} unidades/tic`);
    }
}

testSR50().catch(console.error);
