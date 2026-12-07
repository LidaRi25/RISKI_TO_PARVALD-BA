@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title KIB2 - Riski un to parvaldiba

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [KLUDA] Node.js nav uzstadits.
  echo Lejupielade LTS versiju no https://nodejs.org ^(22.13 vai jaunaku^), uzstadi un palaid so failu velreiz.
  echo.
  pause
  exit /b 1
)

node -e "const [a,b]=process.versions.node.split(\".\").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 (
  echo.
  echo [KLUDA] Nepieciesams Node.js 22.13 vai jaunaks. Tev ir:
  node --version
  echo Atjaunini Node.js no https://nodejs.org
  echo.
  pause
  exit /b 1
)

findstr /b /c:"ADMIN_PASSWORD_HASH=scrypt" .env >nul 2>nul
if errorlevel 1 (
  echo.
  echo Pirma palaisana: jaiestata pedagoga parole.
  node scripts\setup.js
  if errorlevel 1 ( pause ^& exit /b 1 )
)

echo.
echo Ja Windows ugunsmuris jauta atlauju - atlauj "Privatie tikli", lai audzekni var pieslegties.
node --disable-warning=ExperimentalWarning src\index.js
echo.
echo Serveris ir apturets.
pause
