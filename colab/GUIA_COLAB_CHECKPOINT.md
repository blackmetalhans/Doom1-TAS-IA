# 🎮 CHECKPOINT Y GUÍA SIMPLE: `Doom1-TAS-IA` EN GOOGLE COLAB (CON VISUALES)

> **Para Hans y para Gemini Web:** Este archivo resume el estado exacto del repositorio `Doom1-TAS-IA` y cómo ejecutarlo en Google Colab sin compilar C/Emscripten desde cero.

---

## 1. ¿Qué quedó listo y arreglado hoy?
- **`wasm/chocolate-doom.{js,wasm}`** ya viene precompilado y empaquetado dentro del repo.
- **`doom_wasm_loader.mjs`** resuelve automáticamente `build/src/chocolate-doom.js` (local) o `wasm/chocolate-doom.js` (Colab).
- **`tas_host.mjs` y `scripts/generate_tas_gif.mjs`** ya usan `doom_wasm_loader.mjs` (antes fallaban en Colab por apuntar solo a `build/src/`).
- **`scripts/generate_tas_gif.mjs`** ahora acepta flags CLI:
  ```bash
  node scripts/generate_tas_gif.mjs --iwad ./assets/doom1.wad --lmp ./assets/episode1_tas_ani.lmp --out-gif ./colab_out/gameplay.gif --out-radar ./colab_out/radar.gif --episode 1 --map 1
  ```
- **`colab/Doom_TAS_IA_Cloud_Trainer.ipynb`** quedó refactorizado en 6 celdas:
  1. Instala **Node.js 20** y clona/actualiza el repo.
  2. Selector **`TARGET_PRESET`** (`DOOM1_E1M1` o `DOOM2_MAP01`) + descarga automática de **Freedoom BSD** (o montaje opcional de Drive con `doom1.wad` / `doom2.wad`).
  3. Corre el motor **WASM**, extrae waypoints **BFS** (`WADNavigator`), guarda `.lmp` + `telemetry.json` y genera **`gameplay.gif` (320x200 real) + `radar.gif`**.
  4. Muestra en pantalla los **2 gráficos Matplotlib** (Velocidad por TIC y Radar XY con waypoints) + los **2 GIFs animados lado a lado**.
  5. Celda opcional para correr **`beam_search_tas.mjs`**.
  6. Descarga de `.lmp` y `.gif`.

---

## 2. Cómo probarlo en 3 pasos (sin perderte en 5 días más)
### Opción A: Colab Web (con visuales completas)
1. Sube tus cambios a GitHub (`git add -A && git commit -m "chore: colab studio visuals" && git push`) **o** abre directo el `.ipynb` en Colab:
   `https://colab.research.google.com/github/blackmetalhans/Doom1-TAS-IA/blob/master/colab/Doom_TAS_IA_Cloud_Trainer.ipynb`
2. Dale a **Entorno de ejecución -> Ejecutar todas** (o celda por celda del 1 al 4).
3. En la Celda 2 puedes cambiar `TARGET_PRESET` entre `DOOM1_E1M1` y `DOOM2_MAP01`. Si quieres probar tu `doom1.wad` original de id Software, activa `USE_GOOGLE_DRIVE = True` y ponlo en `MyDrive/DOOM_IWADS/doom1.wad`.

### Opción B: Colab CLI desde PowerShell local
```powershell
cd C:\Users\Numpay\Desktop\Codes\Doom1-TAS-IA
colab run colab/run_colab_cli.py
```

---

## 3. Prompt listo para pegarle a Gemini Web si retomas en 5 días
> *"Estoy retomando el proyecto `https://github.com/blackmetalhans/Doom1-TAS-IA`. Lee `colab/GUIA_COLAB_CHECKPOINT.md` y `colab/Doom_TAS_IA_Cloud_Trainer.ipynb`. El motor WASM ya está en `wasm/chocolate-doom.{js,wasm}` y se carga vía `doom_wasm_loader.mjs`. Ayúdame a extender el entrenamiento `E1M1` en `beam_search_tas.mjs` / `train_neat.mjs` usando `WADNavigator` para lograr completar el mapa hasta el Exit Switch."*
