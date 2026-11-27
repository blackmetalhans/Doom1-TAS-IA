import createDoomModule from './build/src/chocolate-doom.js';

async function check() {
    const Module = await createDoomModule({ noInitialRun: true });
    const keys = Object.keys(Module).filter(k => k.startsWith('_'));
    console.log("Exported functions count:", keys.length);
    console.log("Exported functions starting with '_':", keys);
    if (Module.asm) {
        console.log("asm exports:", Object.keys(Module.asm).filter(k => k.includes('screen') || k.includes('playpal') || k.includes('video')));
    }
}
check();
