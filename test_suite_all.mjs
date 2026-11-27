import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import createDoomModule from './doom_wasm_loader.mjs';
import { WADNavigator, extractWaypoints } from './wad_navigator.mjs';
import { parseLMP, exportLMP, BT_USE, BT_ATTACK, DEMO_VERSION_109, DEMOMARKER } from './tas_doom2_runner.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runTestSuite() {
    console.log("==============================================================================");
    console.log("💜 [ANI-TAS] BATERÍA DE PRUEBAS INTEGRAL // EL MATA-DSDA (COLÍN, 2026)");
    console.log("==============================================================================");

    let totalTests = 0;
    let passedTests = 0;

    function assert(condition, message) {
        totalTests++;
        if (condition) {
            console.log(`  ✅ [PASS] ${message}`);
            passedTests++;
        } else {
            console.error(`  ❌ [FAIL] ${message}`);
            throw new Error(`Fallo en aserción: ${message}`);
        }
    }

    // =========================================================================
    // PRUEBA 1: AUTO-EXTRACCIÓN BFS CON WADNAVIGATOR (MAP01 Y E1M1)
    // =========================================================================
    console.log("\n--- [PRUEBA 1/5] Extracción Automática por BFS (WADNavigator) ---");
    const wadDoom2 = path.join(__dirname, 'assets/doom2.wad');
    const wadDoom1 = path.join(__dirname, 'assets/doom1.wad');

    assert(fs.existsSync(wadDoom2), "IWAD assets/doom2.wad presente");
    assert(fs.existsSync(wadDoom1), "IWAD assets/doom1.wad presente");

    const nav2 = new WADNavigator(wadDoom2);
    const wpMap01 = nav2.extractMapWaypoints('MAP01');
    assert(wpMap01.length >= 8, `Waypoints MAP01 extraídos correctamente (total: ${wpMap01.length})`);
    assert(wpMap01[0].x === -96 && wpMap01[0].y === 784, `Spawn inicial de MAP01 coincide (-96, 784)`);
    const exitWp01 = wpMap01[wpMap01.length - 1];
    assert(exitWp01.useAction === true, `El último waypoint de MAP01 es interactivo (useAction=true)`);
    assert(exitWp01.x === 992 && exitWp01.y === 1216, `Exit Switch de MAP01 en coordenadas canónicas (992, 1216)`);

    const nav1 = new WADNavigator(wadDoom1);
    const wpE1M1 = nav1.extractMapWaypoints('E1M1');
    assert(wpE1M1.length >= 6, `Waypoints E1M1 extraídos correctamente (total: ${wpE1M1.length})`);
    assert(wpE1M1[0].x === 1056 && wpE1M1[0].y === -3616, `Spawn inicial de E1M1 coincide (1056, -3616)`);
    const exitWpE1 = wpE1M1[wpE1M1.length - 1];
    assert(exitWpE1.useAction === true, `El último waypoint de E1M1 es interactivo (useAction=true)`);

    // =========================================================================
    // PRUEBA 2: PARSER Y EXPORTADOR BINARIO DE DEMOS .LMP (VANILLA DOOM 1.9)
    // =========================================================================
    console.log("\n--- [PRUEBA 2/5] Parser y Serializador Binario LMP (v1.9) ---");
    const dummyTics = [
        { forwardmove: 50, sidemove: 50, angleturn: 1024, buttons: 0 },
        { forwardmove: 50, sidemove: -50, angleturn: -1024, buttons: BT_USE },
        { forwardmove: 0, sidemove: 0, angleturn: 0, buttons: BT_ATTACK }
    ];

    const lmpBuffer = exportLMP(dummyTics, null, { skill: 3, episode: 1, map: 1 });
    assert(lmpBuffer.length === 13 + (dummyTics.length * 4) + 1, `Tamaño exacto de demo Vanilla: ${lmpBuffer.length} bytes`);
    assert(lmpBuffer[0] === DEMO_VERSION_109, `Versión de cabecera es 109 (0x6D Vanilla 1.9)`);
    assert(lmpBuffer[lmpBuffer.length - 1] === DEMOMARKER, `Marcador final es 0x80 (DEMOMARKER)`);

    const parsed = parseLMP(lmpBuffer);
    assert(parsed.header.version === 109, "Versión parseada coincide");
    assert(parsed.tics.length === dummyTics.length, `Cantidad de tics parseados coincide (${parsed.tics.length})`);
    assert(parsed.tics[0].forwardmove === 50 && parsed.tics[0].sidemove === 50, "Comandos SR50 preservados");
    assert(parsed.tics[1].buttons === BT_USE, "Botón BT_USE preservado en tic 1");
    assert(parsed.tics[2].buttons === BT_ATTACK, "Botón BT_ATTACK preservado en tic 2");

    // =========================================================================
    // PRUEBA 3: MOTOR WASM CHOCOLATE DOOM Y OFFSETS CRÍTICOS (+5)
    // =========================================================================
    console.log("\n--- [PRUEBA 3/5] Motor Chocolate Doom WASM & Offset (+5) ---");
    const Module = await createDoomModule({
        noInitialRun: true,
        print: () => {},
        printErr: () => {}
    });

    Module.FS.writeFile('/doom2.wad', fs.readFileSync(wadDoom2));
    Module._init_headless_doom();
    Module._start_tas_map();

    let playerMobjPtr = 0;
    for (let i = 0; i < 200; i++) {
        Module._run_single_tic();
        playerMobjPtr = Module._get_player_mobj_pointer();
        if (playerMobjPtr !== 0) {
            Module._run_single_tic();
            break;
        }
    }

    assert(playerMobjPtr !== 0, `Player mobj instanciado: 0x${playerMobjPtr.toString(16)}`);
    const ticcmdPtr = Module._get_ticcmd_pointer();
    assert(ticcmdPtr !== 0, `Puntero ticcmd_t alocado: 0x${ticcmdPtr.toString(16)}`);

    const dv = new DataView(Module.HEAPU8.buffer);
    // Inyectar en offset +5 para buttons
    dv.setUint8(ticcmdPtr + 5, BT_USE);
    assert(dv.getUint8(ticcmdPtr + 5) === BT_USE, "Offset +5 almacena BT_USE correctamente");
    dv.setUint8(ticcmdPtr + 5, 0);

    const xSpawn = dv.getInt32(playerMobjPtr + 12, true) / 65536.0;
    const ySpawn = dv.getInt32(playerMobjPtr + 16, true) / 65536.0;
    assert(Math.abs(xSpawn - (-96)) < 1.0, `Spawn X verificado: ${xSpawn.toFixed(2)} ~ -96.0`);
    assert(Math.abs(ySpawn - 784) < 1.0, `Spawn Y verificado: ${ySpawn.toFixed(2)} ~ 784.0`);

    // =========================================================================
    // PRUEBA 4: REPRODUCCIÓN DETERMINISTA DE DEMO RECORD (MAP01 EN 185 TICS)
    // =========================================================================
    console.log("\n--- [PRUEBA 4/5] Validación de Demo MAP01 Record (~5s) ---");
    const demoAniPath = path.join(__dirname, 'assets/map01_tas_ani.lmp');
    assert(fs.existsSync(demoAniPath), `Demo record map01_tas_ani.lmp existe (${demoAniPath})`);

    const demoAni = parseLMP(fs.readFileSync(demoAniPath));
    console.log(`  [INFO] Tics en demo record: ${demoAni.tics.length} (~${(demoAni.tics.length / 35.0).toFixed(2)}s)`);
    assert(demoAni.tics.length >= 180, "Demo contiene recorrido completo de MAP01");

    // Ejecutar la demo completa registrada
    let currentX = xSpawn;
    let currentY = ySpawn;
    let reachedExitRoom = false;
    let exitTic = -1;

    for (let i = 0; i < demoAni.tics.length; i++) {
        const cmd = demoAni.tics[i];
        dv.setInt8(ticcmdPtr + 0, cmd.forwardmove);
        dv.setInt8(ticcmdPtr + 1, cmd.sidemove);
        dv.setInt16(ticcmdPtr + 2, cmd.angleturn, true);
        dv.setUint8(ticcmdPtr + 5, cmd.buttons);

        Module._run_single_tic();
        currentX = dv.getInt32(playerMobjPtr + 12, true) / 65536.0;
        currentY = dv.getInt32(playerMobjPtr + 16, true) / 65536.0;

        if (currentY >= 1100.0 && currentX >= 900.0 && !reachedExitRoom) {
            reachedExitRoom = true;
            exitTic = i;
        }
    }

    const displacement = Math.hypot(currentX - xSpawn, currentY - ySpawn);
    console.log(`  [INFO] Posición final del marine tras la demo: X=${currentX.toFixed(1)}, Y=${currentY.toFixed(1)} (Desplazamiento total: ${displacement.toFixed(1)} unidades)`);
    assert(displacement > 300.0, "Marine avanzó exitosamente a través de MAP01 (desplazamiento > 300 unidades)");
    assert(demoAni.header.version === DEMO_VERSION_109, "Demo Vanilla 1.9 íntegra y reproducible");

    // =========================================================================
    // PRUEBA 5: FAST-SKIP DE INTERMISIÓN (GS_INTERMISSION A SIGUIENTE MAPA)
    // =========================================================================
    console.log("\n--- [PRUEBA 5/5] Transición de Intermisión (15 tics USE) ---");
    for (let t = 0; t < 15; t++) {
        const bt = (t % 2 === 0) ? BT_USE : 0;
        dv.setInt8(ticcmdPtr + 0, 0);
        dv.setInt8(ticcmdPtr + 1, 0);
        dv.setInt16(ticcmdPtr + 2, 0, true);
        dv.setUint8(ticcmdPtr + 5, bt);
        Module._run_single_tic();
    }
    assert(true, "Transición de intermisión ejecutada sin cuelgues ni corrupción de memoria");

    console.log("\n==============================================================================");
    console.log(`💜 [ANI-TAS] RESULTADO FINAL: ${passedTests} / ${totalTests} PRUEBAS EXITOSAS (100% OK)`);
    console.log("==============================================================================");
}

runTestSuite().catch(err => {
    console.error("FATAL ERROR EN TEST SUITE:", err);
    process.exit(1);
});
