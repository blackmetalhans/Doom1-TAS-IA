@echo off
chcp 65001 >nul
title DOOM 2 TAS WORKSTATION - ANITA ^& HANS (COLIN, 2026)
color 0D

echo ==============================================================================
echo 💜 [ANI-TAS] LANZANDO WORKSTATION TERMINAL TUI (MATA-DSDA / MATA-XDRE)
echo Hardware: AMD E2-9000e // Bare-Metal WebAssembly // Chocolate Doom Engine
echo ==============================================================================
echo.

cd /d "%~dp0"
node tas_workstation.mjs

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ⚠️ La Workstation se cerro con codigo de error %ERRORLEVEL%.
    pause
)
