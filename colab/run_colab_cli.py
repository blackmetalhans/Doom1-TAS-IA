#!/usr/bin/env python3
"""
Doom1-TAS-IA // Runner Headless para Google Colab CLI
Uso desde Windows/Linux:
    colab run colab/run_colab_cli.py
"""
import json
import os
import shutil
import subprocess
import sys
import urllib.request
import zipfile

REPO_URL = "https://github.com/blackmetalhans/Doom1-TAS-IA.git"
REPO_DIR = "/content/Doom1-TAS-IA"
FREEDOOM_URL = "https://github.com/freedoom/freedoom/releases/download/v0.13.0/freedoom-0.13.0.zip"


def sh(cmd: str) -> None:
    print(f"$ {cmd}", flush=True)
    subprocess.run(cmd, shell=True, check=True)


def ensure_node() -> None:
    if shutil.which("node"):
        ver = subprocess.check_output(["node", "-v"]).decode().strip()
        major = int(ver.lstrip("v").split(".")[0])
        print(f"[ANI-COLAB-CLI] Node detectado: {ver}", flush=True)
        if major >= 18:
            return
    print("[ANI-COLAB-CLI] Instalando Node.js 20 LTS...", flush=True)
    sh("curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt-get install -y nodejs")


def ensure_repo() -> None:
    if os.path.exists(REPO_DIR):
        sh(f"git -C {REPO_DIR} pull --ff-only")
    else:
        sh(f"git clone --depth 1 {REPO_URL} {REPO_DIR}")
    os.chdir(REPO_DIR)


def ensure_freedoom() -> None:
    os.makedirs("assets", exist_ok=True)
    if os.path.exists("assets/doom1.wad") and os.path.exists("assets/doom2.wad"):
        return
    print("[ANI-COLAB-CLI] Descargando Freedoom 0.13.0 (BSD)...", flush=True)
    zip_path = "/tmp/freedoom.zip"
    urllib.request.urlretrieve(FREEDOOM_URL, zip_path)
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.namelist():
            low = member.lower()
            if low.endswith("freedoom1.wad") and not os.path.exists("assets/doom1.wad"):
                with zf.open(member) as src, open("assets/doom1.wad", "wb") as dst:
                    shutil.copyfileobj(src, dst)
            elif low.endswith("freedoom2.wad") and not os.path.exists("assets/doom2.wad"):
                with zf.open(member) as src, open("assets/doom2.wad", "wb") as dst:
                    shutil.copyfileobj(src, dst)


def run_simulation() -> None:
    driver = r"""
import fs from 'fs';
import createDoomModule, { DOOM_WASM_JS_PATH } from './doom_wasm_loader.mjs';
import { WADNavigator } from './wad_navigator.mjs';
import { parseLMP, exportLMP } from './tas_doom2_runner.mjs';

console.log('[ANI-COLAB-CLI] WASM:', DOOM_WASM_JS_PATH);
const nav = new WADNavigator('./assets/doom2.wad');
const wps = nav.extractMapWaypoints('MAP01');
console.log('[ANI-COLAB-CLI] Waypoints BFS MAP01:', wps.length);

const Module = await createDoomModule({ noInitialRun: true, print: () => {}, printErr: () => {} });
Module.FS.writeFile('/doom2.wad', fs.readFileSync('./assets/doom2.wad'));
Module._init_headless_doom();
Module._start_tas_map();

let mobj = 0;
for (let i = 0; i < 200; i++) {
    Module._run_single_tic();
    mobj = Module._get_player_mobj_pointer();
    if (mobj !== 0) { Module._run_single_tic(); break; }
}
const ticcmdPtr = Module._get_ticcmd_pointer();
const dv = new DataView(Module.HEAPU8.buffer);
const demo = parseLMP(fs.readFileSync('./assets/map01_tas_ani.lmp'));

let prevX = dv.getInt32(mobj + 12, true) / 65536.0;
let prevY = dv.getInt32(mobj + 16, true) / 65536.0;
const spawnX = prevX, spawnY = prevY;
let peak = 0;

for (const cmd of demo.tics) {
    dv.setInt8(ticcmdPtr + 0, cmd.forwardmove);
    dv.setInt8(ticcmdPtr + 1, cmd.sidemove);
    dv.setInt16(ticcmdPtr + 2, cmd.angleturn, true);
    dv.setUint8(ticcmdPtr + 5, cmd.buttons);
    Module._run_single_tic();
    const x = dv.getInt32(mobj + 12, true) / 65536.0;
    const y = dv.getInt32(mobj + 16, true) / 65536.0;
    peak = Math.max(peak, Math.hypot(x - prevX, y - prevY));
    prevX = x; prevY = y;
}

fs.mkdirSync('./colab_out', { recursive: true });
fs.writeFileSync('./colab_out/colab_cli_map01.lmp', exportLMP(demo.tics, null, { skill: 3, episode: 1, map: 1 }));
const summary = {
    tics: demo.tics.length,
    waypoints: wps.length,
    displacement: +Math.hypot(prevX - spawnX, prevY - spawnY).toFixed(2),
    peakSpeed: +peak.toFixed(3),
    finalPos: { x: +prevX.toFixed(2), y: +prevY.toFixed(2) }
};
fs.writeFileSync('./colab_out/summary.json', JSON.stringify(summary, null, 2));
console.log('[ANI-COLAB-CLI] SUMMARY:', JSON.stringify(summary));
"""
    with open("colab_cli_driver.mjs", "w", encoding="utf-8") as f:
        f.write(driver)
    sh("node colab_cli_driver.mjs")


def main() -> int:
    print("💜 [ANI-COLAB-CLI] Iniciando Doom1-TAS-IA en VM de Google Colab...", flush=True)
    ensure_node()
    ensure_repo()
    ensure_freedoom()
    run_simulation()
    print("✅ [ANI-COLAB-CLI] Ejecución completada con éxito.", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
