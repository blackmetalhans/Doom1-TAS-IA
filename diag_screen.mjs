import fs from 'node:fs';
import createDoomModule from './build/src/chocolate-doom.js';

const Module = await createDoomModule({ noInitialRun: true, print: console.log, printErr: console.error });
const wad = fs.readFileSync('./assets/doom2.wad');
Module.FS.writeFile('/doom2.wad', new Uint8Array(wad));
Module._init_headless_doom();
Module._start_tas_map();
for (let i = 0; i < 10; i++) Module._run_single_tic();
const ptr = Module._get_screen_buffer();
const buf = Module.HEAPU8.subarray(ptr, ptr + 64000);
let nonZero = 0;
let rowCounts = new Array(200).fill(0);
for (let y = 0; y < 200; y++) {
  for (let x = 0; x < 320; x++) {
    if (buf[y * 320 + x] !== 0) {
      nonZero++;
      rowCounts[y]++;
    }
  }
}
console.log('NonZero pixels:', nonZero, 'Active rows:', rowCounts.filter(c => c > 0).length);
