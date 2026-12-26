@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js。请安装 Node.js 20 或更高版本，或双击 index.html 单人试玩。
  pause
  popd
  exit /b 1
)
set "HOST="
set "PORT=47321"
node.exe party.cjs
if errorlevel 1 pause
popd
endlocal
