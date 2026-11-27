import fs from 'fs';
import path from 'path';
import createDoomModule from './build/src/chocolate-doom.js';

async function findGlobals() {
    const Module = await createDoomModule({
        noInitialRun: true,
        print: () => {},
        printErr: () => {}
    });

    const iwadPath = path.resolve('./assets/doom1.wad');
    Module.FS.writeFile('/doom1.wad', fs.readFileSync(iwadPath));

    Module._init_headless_doom();
    Module._start_tas_map();

    for (let i = 0; i < 10; i++) Module._run_single_tic();

    const ticcmdPtr = Module._get_ticcmd_pointer();
    console.log("ticcmdPtr:", ticcmdPtr.toString(16), ticcmdPtr);

    // Busquemos en la vecindad de ticcmdPtr o en la sección de datos estáticos
    // Sabemos que players[0].cmd está en ticcmdPtr.
    // players[0] tiene un tamaño de sizeof(player_t).
    // sizeof(player_t) en 32 bits es alrededor de 200-300 bytes.
    // Busquemos en la memoria dónde está gamemap (=1), gameepisode (=1), gameskill (=2)
    const heap32 = Module.HEAP32;
    const candidates = [];
    for (let i = 1000; i < 30000; i++) {
        // Buscamos una secuencia donde gamemap == 1 y gameepisode == 1 y gameskill == 2
        // o inspeccionamos los offsets
        if (heap32[i] === 2 && heap32[i+1] === 1 && heap32[i+2] === 1) {
            candidates.push({ offset: i * 4, hex: "0x" + (i*4).toString(16), val: [heap32[i], heap32[i+1], heap32[i+2], heap32[i+3]] });
        }
    }
    console.log("Candidatos para gameskill, gameepisode, gamemap:", candidates);
}

findGlobals().catch(console.error);
