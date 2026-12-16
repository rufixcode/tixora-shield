@echo off
setlocal
cd /d "%~dp0"
if not exist "backend\node_modules\.bin\tsc.cmd" (
  call npm.cmd --prefix backend ci || goto failed
)
call npm.cmd --prefix backend run build || goto failed
pushd backend
node -r dotenv/config -e "process.exit(require('./dist/localAI').aiStatus().state==='llama-server missing'?1:0)"
if errorlevel 1 (
  echo The copied Qwen model needs the llama.cpp runtime.
  choice /M "Install llama.cpp with Windows Package Manager"
  if errorlevel 2 goto failed
  winget install --id ggml.llamacpp --exact --source winget
  if errorlevel 1 goto failed
  set "PATH=%PATH%;%USERPROFILE%\AppData\Local\Microsoft\WinGet\Links"
)
call npm.cmd run ai:check || goto failed
popd
echo Restart Shield and open Settings after signing in.
pause
exit /b 0
:failed
echo Check docs\local-ai.md. If installation just finished, reopen PowerShell and rerun this script.
pause
exit /b 1
