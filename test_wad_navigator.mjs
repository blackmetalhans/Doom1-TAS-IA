import path from 'path';
import { WADNavigator, extractWaypoints } from './wad_navigator.mjs';

console.log("=== TEST WAD NAVIGATOR ===");

const doom2Wad = path.resolve('./assets/doom2.wad');
const doom1Wad = path.resolve('./assets/doom1.wad');

console.log("\n--- TEST MAP01 (DOOM2.WAD) ---");
const nav2 = new WADNavigator(doom2Wad);
const wpMap01 = nav2.extractMapWaypoints('MAP01');
console.log(`Waypoints extraídos para MAP01: ${wpMap01.length}`);
wpMap01.forEach((wp, idx) => {
    console.log(`  [${idx}] (${wp.x}, ${wp.y}) -> ${wp.desc} (useAction: ${wp.useAction})`);
});

console.log("\n--- TEST E1M1 (DOOM1.WAD) ---");
const nav1 = new WADNavigator(doom1Wad);
const wpE1M1 = nav1.extractMapWaypoints('E1M1');
console.log(`Waypoints extraídos para E1M1: ${wpE1M1.length}`);
wpE1M1.forEach((wp, idx) => {
    console.log(`  [${idx}] (${wp.x}, ${wp.y}) -> ${wp.desc} (useAction: ${wp.useAction})`);
});

console.log("\n=== TEST FINALIZADO CON ÉXITO ===");
