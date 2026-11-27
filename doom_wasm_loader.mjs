import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Resuelve automáticamente el módulo Emscripten de Chocolate Doom:
 * 1) build/src/chocolate-doom.js (compilación local fresca)
 * 2) wasm/chocolate-doom.js (binario estable empaquetado para Colab / clones limpios)
 */
const candidates = [
    path.join(__dirname, 'build', 'src', 'chocolate-doom.js'),
    path.join(__dirname, 'wasm', 'chocolate-doom.js'),
];

const resolvedPath = candidates.find((p) => fs.existsSync(p));
if (!resolvedPath) {
    throw new Error(
        `[ANI-WASM] No se encontró chocolate-doom.js en:\n  - ${candidates.join('\n  - ')}`
    );
}

const { default: createDoomModule } = await import(pathToFileURL(resolvedPath).href);

export { resolvedPath as DOOM_WASM_JS_PATH };
export default createDoomModule;
