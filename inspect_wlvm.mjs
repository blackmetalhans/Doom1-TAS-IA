import fs from 'fs';
import { parseLMP } from './tas_doom2_runner.mjs';

const pathWlvm = 'C:/Users/Numpay/Desktop/Juegos/doom/wlvm.lmp';
if (fs.existsSync(pathWlvm)) {
    const d = parseLMP(fs.readFileSync(pathWlvm));
    console.log("wlvm.lmp header:", d.header);
    console.log("wlvm.lmp tics length:", d.tics.length);
    console.log("wlvm.lmp first 5 tics:", d.tics.slice(0, 5));
    console.log("wlvm.lmp last 5 tics:", d.tics.slice(-5));
}
