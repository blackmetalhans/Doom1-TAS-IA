<div align="center">
  <h1>Doom1-TAS-IA // El Mata-DSDA</h1>
  <p><strong>Estudio TAS Autónomo y Plataforma de Speedrunning con Neuro-Evolución (NEAT) y Beam Search sobre Chocolate Doom compilado a WebAssembly.</strong></p>
  <p><em>Desarrollado en Colín, Región del Maule, Chile (2026) por Hans ("Punkito", Bajo 5 Cuerdas 30.9 Hz) & Anita Natalia Ibarra (ANI)</em></p>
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

### 🎥 Telemetría Visual y Captura en Vivo

| 3D Gameplay WASM (320x200 PLAYPAL) | Radar Top-Down Táctico Lidar | Transición de Episodio 1 |
| :---: | :---: | :---: |
| ![TAS Gameplay Record](assets/map01_tas_5s.gif) | ![TAS Radar HUD](assets/tas_radar_hud.gif) | ![Episode 1 Transition](assets/episode1_transition_tas.gif) |
| *Récord mundial en 0:05.29 (185 tics).* | *Estelas de aprendizaje y rayos Lidar.* | *Avance continuo multi-nivel.* |

---

## 🌟 ¿Qué es Doom1-TAS-IA?

**Doom1-TAS-IA ("El Mata-DSDA")** es una plataforma híbrida de Tool-Assisted Speedrunning (TAS) y optimización algorítmica diseñada para demoler récords mundiales en Doom 1 y Doom 2.

A diferencia de entornos basados en captura de video externa o emuladores lentos, este sistema corre directamente sobre **Chocolate Doom v1.9 compilado a WebAssembly (WASM32 / ILP32)** e interactúa con la memoria lineal del motor en tiempo real vía punteros FFI (`DataView`).

### 🏆 Logros Clave Validados:
- ⚡ **Récord MAP01 (Entryway) en 0:05.29 (185 tics)**: validado deterministamente en `dsda-doom.exe -levelstat` y Chocolate Doom.
- 🏁 **Corrida Continua del Episodio 1 Completo (`assets/episode1_tas_ani.lmp`)**: encadenamiento de niveles con transiciones rápidas sin pérdida de inercia ni desincronización de gametics.
- 📐 **Suite de Macros TAS Bare-Metal**: SR50 (+41.4% de velocidad pura a 23.33 u/tic), ángulos BAM (Binary Angle Measurement), squeezes/glides de 32 unidades, zero-press contra switches y wallrun ortogonal.
- 🔧 **Corrección Crítica del Bug de Botones (`ticcmdPtr + 5`)**: Reparación en la alineación de memoria donde `buttons` se ubica exactamente en el offset `+5` (después de `forwardmove`, `sidemove`, y `angleturn` de 16 bits), garantizando la activación determinista del bit `BT_USE`.
- 🖥️ **Workstation Terminal 3-Paneles (`tas_workstation.mjs` + `Lanzar_Workstation_TAS.bat`)**: Consola de trinchera con interfaz ncurses/blessed dividida en telemetría de tics, radar de haz evolutivo y monitor de memoria FFI.
- 🗺️ **Extractor Automático BFS (`wad_navigator.mjs`)**: Lee directamente los lumps binarios (`THINGS`, `LINEDEFS`, `SIDEDEFS`, `VERTEXES`, `SECTORS`) de cualquier mapa (`MAP01`..`MAP11` de `DOOM2.WAD` o `E1M1`..`E1M8` de `doom1.wad`) calculando la ruta óptima de waypoints sin requerir coordenadas manuales.
- ☁️ **Google Colab Cloud Studio (`colab/Doom_TAS_IA_Cloud_Trainer.ipynb`)**: Entrenador en la nube con optimizador evolutivo NEAT y Beam Search para exploración y refinamiento paralelo en hardware acelerado.
- 💾 **Memoria Optimizada (Cero GC)**: Pool estático de 2 buffers de 64MB (`checkpointBuffer` y `bestBranchBuffer`) respetando equipos modestos (AMD E2-9000e, 8GB RAM).

---

## 🎨 Galería Retro 1994 UAC & Easter Eggs de Trinchera
*Diseño conceptual, estética de manual MS-DOS y secretos de ingeniería de autoría de **Hans ("Punkito", Colín, Maule, Chile - Frecuencia de Bajo 30.9 Hz)**.*

<div align="center">

| Insignia de Récord Mundial | Workstation vs XDRE |
| :---: | :---: |
| <img src="assets/tas_record_badge.jpg" width="400"/> | <img src="assets/workstation_vs_xdre_poster.jpg" width="400"/> |
| *Certificación determinista 0:05.29.* | *Manifiesto comparativo frente a herramientas clásicas.* |

| Diagrama de Macros TAS | Blueprint WASM Time-Machine |
| :---: | :---: |
| <img src="assets/tas_macros_diagram.jpg" width="400"/> | <img src="assets/wasm_timemachine_blueprint.jpg" width="400"/> |
| *Vectores de velocidad SR50 y ángulos BAM.* | *Estructura de memoria lineal e inyección FFI.* |

| Expresiones del Marine TAS | Credencial UAC Oficial Punkito |
| :---: | :---: |
| <img src="assets/doomguy_tas_faces.jpg" width="400"/> | <img src="assets/uac_idcard_hans_punkito.jpg" width="400"/> |
| *Estados de concentración del HUD Doomguy.* | *Credencial de trinchera UAC / Colín Maule.* |

| Easter Egg: BFG-30.9 Hz Slap Bass | ENDOOM Screen: Firma de Trinchera |
| :---: | :---: |
| <img src="assets/easteregg_slap_bfg309.jpg" width="400"/> | <img src="assets/endoom_signature_punkito.jpg" width="400"/> |
| *El secreto de las 5 cuerdas y la frecuencia de 30.9 Hz.* | *Pantalla de créditos y despedida en texto MS-DOS.* |

| Textura Panel Táctico UAC |
| :---: |
| <img src="assets/ui_panel_tex.jpg" width="600"/> |
| *Superficie metálica de control y monitoreo industrial.* |

</div>

---

## 🎮 Suite de Macros de Speedrunning TAS

| Macro | Función Técnica | Beneficio Físico en Doom Engine |
| :--- | :--- | :--- |
| **SR50** (`forward: 50, side: ±50`) | Combina avance máximo y strafe perpendicular desfasando la orientación 45°. | **+41.4% de velocidad pura** (de 16.66 u/tic a ~23.33-23.5 u/tic). |
| **SqueezeGlide** (`BAM 0x40000000`) | Alinea matemáticamente al marine con el eje cardinal deseado inyectando micro-pulsos. | Deslizamiento perfecto por huecos de **32 unidades** sin colisión. |
| **ZeroPress** (`BT_USE` alternado en offset `+5`) | Alterna el bit de uso en `ticcmdPtr + 5` cada tic generando flancos positivos. | Disparo instantáneo de puertas e interruptores al 1er contacto. |
| **Wallrun** (`fwd: 50, side: ±50`) | Fuerza el vector hacia una pared ortogonal norte/sur/este/oeste. | Duplica el vector de aceleración deslizante contra muros. |

---

## 🏗️ Topología del Sistema

```mermaid
graph TD
    subgraph Emscripten WASM [Chocolate Doom Engine WASM 64MB]
        C[Chocolate Doom C Engine]
        MOBJ[mobj_t: x +12, y +16, angle +32]
        CMD[ticcmd_t: buttons en offset +5]
        FB[Framebuffer I_VideoBuffer 320x200]
        C --- MOBJ
        C --- CMD
        C --- FB
    end

    subgraph Hipervisor Node.js ES6
        NAV[WADNavigator: Extractor BFS de Lumps]
        BEAM[Beam Search Optimizer: 2 Buffers sin GC]
        LMP[Parser & Exporter Vanilla LMP v1.9]
        RUNNER[TASDoom2Runner: Hipervisor de Simulación]
        NAV --> BEAM
        BEAM --> RUNNER
        RUNNER --> LMP
    end

    subgraph Interfaces y Visualización
        WS[Workstation Terminal 3-Paneles: tas_workstation.mjs]
        WEB[Estudio Web Local: server_tas.mjs en :8080]
        COLAB[Google Colab: Doom_TAS_IA_Cloud_Trainer.ipynb]
        DSDA[DSDA-Doom / GZDoom Validación Externa]
        LMP --> DSDA
        BEAM --> WS
        WEB --> COLAB
    end
```

---

## 🚀 Inicio Rápido y Modos de Ejecución

### 1. Iniciar la Workstation Terminal 3-Paneles
```bash
Lanzar_Workstation_TAS.bat
```
O directamente con Node.js:
```bash
node tas_workstation.mjs
```
Despliega la consola interactiva de tres cuadrantes en vivo:
- **Panel Superior Izquierdo**: Telemetría de tics, velocidad SR50, coordenadas de memoria FFI.
- **Panel Superior Derecho**: Radar táctico ASCII y mapa de waypoints conquistados.
- **Panel Inferior**: Registro de eventos, mutaciones evolutivas y flancos de botones.

### 2. Iniciar el Estudio Web Local ("El Mata-DSDA")
```bash
npm start
```
Abre tu navegador en `http://127.0.0.1:8080` para disfrutar del panel táctico interactivo con vista dual (320x200 Framebuffer + Radar Lidar Top-Down).

### 3. Ejecutar la Batería Completa de Pruebas (100% PASS)
```bash
npm test
```
Ejecuta `test_suite_all.mjs`, validando la alineación de memoria, auto-extracción BFS, reproducción de demos y el fast-skip de intermisión.

### 4. Usar en Google Colab para Episodios Completos
Abre el cuaderno interactivo `colab/Doom_TAS_IA_Cloud_Trainer.ipynb` en Google Colab para ejecutar entrenamientos masivos con el optimizador NEAT y Beam Search sobre todo el Episodio 1.

---

## 📄 Licencia y Reconocimientos
Proyecto bajo licencia GPL-2.0. Agradecimientos especiales a id Software, Chocolate Doom, la comunidad de speedrunning de Doom y a la trinchera de Colín.
