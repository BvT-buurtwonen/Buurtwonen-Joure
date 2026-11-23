@echo off
chcp 65001 >nul
title Buurtwonen Joure - terugzetten
if not exist "%~dp0scripts\terugzetten.ps1" (
  echo.
  echo FOUT: de map "scripts" is niet gevonden naast dit bestand.
  echo.
  echo Je start dit bestand waarschijnlijk vanuit het zip-bestand zelf.
  echo Doe het zo:
  echo   1. Rechtermuisknop op BuurtwonenJoure-beheer.zip - Alles uitpakken...
  echo   2. Open de uitgepakte map BuurtwonenJoure-beheer
  echo   3. Dubbelklik daar op 3_terugzetten.cmd
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\terugzetten.ps1"
if errorlevel 1 (
  echo.
  echo Er ging iets mis bij het starten van PowerShell. Maak een schermafbeelding van dit venster.
  pause
)
