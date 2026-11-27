<div align="center">
  <h1>Doom1-TAS-IA // The DSDA-Killer</h1>
  <p><strong>Autonomous Tool-Assisted Speedrunning (TAS) Platform powered by NeuroEvolution (NEAT) & Beam Search on Chocolate Doom compiled to WebAssembly.</strong></p>
  <p><em>Engineered in Colín, Maule Region, Chile (2026) by Hans ("Punkito", 5-String Bass 30.9 Hz) & Anita Natalia Ibarra (ANI)</em></p>
  <a href="https://colab.research.google.com/github/blackmetalhans/Doom1-TAS-IA/blob/master/colab/Doom_TAS_IA_Cloud_Trainer.ipynb">
    <img src="https://colab.research.google.com/assets/colab-badge.svg" alt="Open In Colab" height="28">
  </a>
  &nbsp;
  <a href="https://buymeacoffee.com/punkito">
    <img src="https://img.shields.io/badge/Buy_Me_A_Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black" alt="Buy Me A Coffee">
  </a>
</div>

<br/>

<div align="center">
  <img src="assets/ui_banner_tas.jpg" alt="Doom TAS-IA Tactical Banner" width="100%"/>
</div>

<br/>

### 🎥 Live Visual Telemetry & Framebuffer Capture

| 3D Gameplay WASM (320x200 PLAYPAL) | Tactical Top-Down Radar HUD | Episode 1 Transition Fast-Skip |
| :---: | :---: | :---: |
| ![TAS Gameplay Record](assets/map01_tas_5s.gif) | ![TAS Radar HUD](assets/tas_radar_hud.gif) | ![Episode 1 Transition](assets/episode1_transition_tas.gif) |
| *World record pace in 0:05.29 (185 tics).* | *Lidar raycasting & learning trails.* | *Continuous multi-level progression.* |

---

## 🌟 Overview

**Doom1-TAS-IA ("The DSDA-Killer")** is a high-performance, deterministic Tool-Assisted Speedrun platform designed to conquer classic Doom 1 and Doom 2 maps. Running headless Chocolate Doom v1.9 inside WebAssembly (WASM32 / ILP32), it interacts directly with linear memory via FFI DataViews, achieving zero video overhead and zero IPC latency.

### 🏆 Key Verified Milestones:
- ⚡ **MAP01 Record**: Completed in **0:05.29 (185 tics)**, verified deterministically in `dsda-doom.exe -levelstat` and Chocolate Doom.
- 🏁 **Continuous Episode 1 Run (`assets/episode1_tas_ani.lmp`)**: Multi-level chain with fast-skip intermissions, zero momentum loss, and gametic lockstep synchronization.
- 📐 **Bare-Metal TAS Macro Suite**: True SR50 (+41.4% speed at 23.33 u/tic), BAM (Binary Angle Measurement) precision, 32-unit gap squeezes, zero-press switch spamming, and orthogonal wallrunning.
- 🔧 **Buttons Memory Bug Fix (`ticcmdPtr + 5`)**: Resolved memory alignment offset bug by placing `buttons` exactly at offset `+5` (following `forwardmove`, `sidemove`, and 16-bit `angleturn`), guaranteeing reliable `BT_USE` activation.
- 🖥️ **3-Panel Terminal Workstation (`tas_workstation.mjs` + `Lanzar_Workstation_TAS.bat`)**: Interactive terminal console featuring live tic telemetry, ASCII radar, and FFI linear memory monitoring.
- 🗺️ **Automatic BFS Waypoint Extractor (`wad_navigator.mjs`)**: Parses binary map lumps (`THINGS`, `LINEDEFS`, `SIDEDEFS`, `VERTEXES`, `SECTORS`) across any map (`MAP01`..`MAP11` or `E1M1`..`E1M8`) without requiring manual coordinate hardcoding.
- ☁️ **Google Colab Cloud Studio (`colab/Doom_TAS_IA_Cloud_Trainer.ipynb`)**: Cloud trainer running parallel NEAT and Beam Search optimization suites on accelerated hardware.
- 💾 **Hardware-Conscious Architecture**: 2-buffer static pool (zero GC allocations during Beam Search rollouts), optimized for modest hardware (AMD E2-9000e, 8GB RAM).

---

## 🎨 Retro 1994 UAC Gallery & Easter Eggs
*Concept art, MS-DOS manual aesthetic, and engineering secrets authored by **Hans ("Punkito", Colín, Maule, Chile - 30.9 Hz 5-String Bass Tuning)**.*

<div align="center">

| World Record Badge | Workstation vs XDRE |
| :---: | :---: |
| <img src="assets/tas_record_badge.jpg" width="400"/> | <img src="assets/workstation_vs_xdre_poster.jpg" width="400"/> |
| *Deterministic 0:05.29 verification.* | *Comparative manifesto vs classic TAS utilities.* |

| TAS Macros Diagram | WASM Time-Machine Blueprint |
| :---: | :---: |
| <img src="assets/tas_macros_diagram.jpg" width="400"/> | <img src="assets/wasm_timemachine_blueprint.jpg" width="400"/> |
| *SR50 velocity vectors and BAM angles.* | *Linear memory layout & FFI injection.* |

| Doomguy TAS HUD States | Punkito Official UAC ID Card |
| :---: | :---: |
| <img src="assets/doomguy_tas_faces.jpg" width="400"/> | <img src="assets/uac_idcard_hans_punkito.jpg" width="400"/> |
| *Extreme focus and progression expressions.* | *Trench UAC ID / Colín Maule Chile.* |

| Easter Egg: BFG-30.9 Hz Slap Bass | ENDOOM Screen: Trench Signature |
| :---: | :---: |
| <img src="assets/easteregg_slap_bfg309.jpg" width="400"/> | <img src="assets/endoom_signature_punkito.jpg" width="400"/> |
| *The secret of the 5 strings and 30.9 Hz sub-bass.* | *MS-DOS text mode exit credits.* |

| Tactical UAC Metal Panel Texture |
| :---: |
| <img src="assets/ui_panel_tex.jpg" width="600"/> |
| *Industrial control & monitoring surface.* |

</div>

---

## 🎮 TAS Macro Suite

| Macro | Engineering Rationale | Doom Engine Physical Advantage |
| :--- | :--- | :--- |
| **SR50** (`forward: 50, side: ±50`) | Full forward and strafe vector with a 45° angular offset. | **+41.4% top speed** (23.33-23.5 u/tic vs 16.66 u/tic standard). |
| **SqueezeGlide** (`BAM 0x40000000`) | Exact cardinal alignment with sub-unit micro-pulses. | Smooth gliding through **32-unit gap squeezes** without collision. |
| **ZeroPress** (`BT_USE` toggled at offset `+5`) | Alternates use button on `ticcmdPtr + 5` every tic. | Instantaneous door and switch activation on first contact. |
| **Wallrun** (`fwd: 50, side: ±50`) | Drives velocity vector against orthogonal walls. | Explodes sliding acceleration along north/south/east/west lines. |

---

## 🏗️ System Topology

```mermaid
graph TD
    subgraph Emscripten WASM [Chocolate Doom Engine WASM 64MB]
        C[Chocolate Doom C Engine]
        MOBJ[mobj_t: x +12, y +16, angle +32]
        CMD[ticcmd_t: buttons at offset +5]
        FB[Framebuffer I_VideoBuffer 320x200]
        C --- MOBJ
        C --- CMD
        C --- FB
    end

    subgraph Hipervisor Node.js ES6
        NAV[WADNavigator: BFS Lumps Extractor]
        BEAM[Beam Search Optimizer: 2 Buffers Zero-GC]
        LMP[Vanilla LMP v1.9 Parser & Exporter]
        RUNNER[TASDoom2Runner: Simulation Hypervisor]
        NAV --> BEAM
        BEAM --> RUNNER
        RUNNER --> LMP
    end

    subgraph User Interfaces
        WS[3-Panel Workstation Terminal: tas_workstation.mjs]
        WEB[Local Web Studio: server_tas.mjs on :8080]
        COLAB[Google Colab: Doom_TAS_IA_Cloud_Trainer.ipynb]
        DSDA[DSDA-Doom / GZDoom External Verification]
        LMP --> DSDA
        BEAM --> WS
        WEB --> COLAB
    end
```

---

## 🚀 Quickstart & Execution Modes

### 1. Launch 3-Panel Terminal Workstation
```bash
Lanzar_Workstation_TAS.bat
```
Or directly with Node.js:
```bash
node tas_workstation.mjs
```
Launches the 3-quadrant live terminal interface:
- **Top Left**: Tic telemetry, SR50 speed gauge, FFI coordinates.
- **Top Right**: Tactical ASCII radar & conquered waypoints.
- **Bottom**: Event log, evolutionary mutations, button flags.

### 2. Launch Local Web Studio ("The DSDA-Killer")
```bash
npm start
```
Navigate to `http://127.0.0.1:8080` to access the dual-canvas tactical dashboard (320x200 Framebuffer + Lidar Radar).

### 3. Run Comprehensive Test Suite (100% PASS)
```bash
npm test
```
Executes `test_suite_all.mjs`, verifying memory alignment, BFS lump extraction, demo playback, and fast intermission skips.

### 4. Cloud Training in Google Colab (Web & CLI)
- **Colab Web (1-click):** Click the **Open in Colab** badge at the top (or open [`colab/Doom_TAS_IA_Cloud_Trainer.ipynb`](https://colab.research.google.com/github/blackmetalhans/Doom1-TAS-IA/blob/master/colab/Doom_TAS_IA_Cloud_Trainer.ipynb)). It automatically clones the repo, loads the prebuilt `wasm/chocolate-doom.wasm` engine, fetches Freedoom (or mounts your Drive IWADs), runs BFS + Beam Search, plots real tic telemetry, and exports `.lmp` demos.
- **Colab CLI (headless from Windows/Linux):**
```powershell
colab run colab/run_colab_cli.py
# Or using the PowerShell helper:
.\colab\Lanzar_Colab_CLI.ps1
```

---

## 📄 License & Credits
Licensed under GPL-2.0. Special credits to id Software, Chocolate Doom, the Doom speedrunning community, and the Colín engineering trench.
