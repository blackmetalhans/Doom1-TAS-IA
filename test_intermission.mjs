import fs from 'fs';
import path from 'path';
import createDoomModule from './build/src/chocolate-doom.js';

async function testIntermission() {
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
    
    console.log("playerMobjPtr:", playerMobjPtr.toString(16));
    console.log("ticcmdPtr:", ticcmdPtr.toString(16));

    // Teletransportar al marine justo frente al exit switch de E1M1 para probar activación
    // Switch de salida de E1M1 está en x=2816, y=-3840, mirando hacia el sur (270 grados = 0xc0000000)
    // El switch line está en y=-3840, x entre 2800 y 2832.
    // Escribamos la posición del marine justo a 32 unidades del switch
    const ptr32 = playerMobjPtr / 4;
    Module.HEAP32[ptr32 + 3] = (2816 * 65536); // x
    Module.HEAP32[ptr32 + 4] = (-3800 * 65536); // y (mirando hacia -3840 al sur)
    Module.HEAP32[ptr32 + 8] = 0xc0000000 >>> 0; // 270 grados (Sur)

    // Pulsar BT_USE (buttons = 2)
    view.setUint8(ticcmdPtr + 7, 2);
    Module._run_single_tic();
    view.setUint8(ticcmdPtr + 7, 0);

    // Revisar si las posiciones se congelan o si pasa a intermission
    let posPrevX = Module.HEAP32[ptr32 + 3];
    let posPrevY = Module.HEAP32[ptr32 + 4];
    console.log("Pos tras pulsar USE:", posPrevX / 65536, posPrevY / 65536);

    for (let t = 0; t < 30; t++) {
        // Enviar BT_USE intermitente para acelerar intermission si ya entró
        view.setUint8(ticcmdPtr + 7, (t % 2 === 1) ? 2 : 0);
        Module._run_single_tic();
        const curX = Module.HEAP32[ptr32 + 3];
        const curY = Module.HEAP32[ptr32 + 4];
        const mobjNow = Module._get_player_mobj_pointer();
        if (mobjNow !== playerMobjPtr) {
            console.log(`[MAPA CAMBIADO!] en tic ${t}, nuevo playerMobjPtr: 0x${mobjNow.toString(16)}`);
            break;
        }
    }
}

testIntermission().catch(console.error);
