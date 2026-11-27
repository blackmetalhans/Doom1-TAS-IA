import fs from 'fs';
import path from 'path';
import createDoomModule from './build/src/chocolate-doom.js';

async function test() {
    const Module = await createDoomModule({
        noInitialRun: true,
        print: () => {},
        printErr: () => {}
    });

    const exports = Object.keys(Module).filter(k => k.startsWith('_'));
    console.log("Exports que contienen 'game' o 'state' o 'info':", 
        exports.filter(k => /game|state|action|info|ticcmd|mobj/i.test(k)));
}

test();
