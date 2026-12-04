@echo off
setlocal EnableExtensions EnableDelayedExpansion
REM ════════════════════════════════════════════════════════════════════════════
REM  EAR OS · AUTOARRANQUE DEL MOTOR LOCAL DE IA (0 TOKENS)
REM ════════════════════════════════════════════════════════════════════════════
REM  Qué hace, en orden y sin adornos:
REM    1. Comprueba si el daemon Ollama responde en el puerto 11434.
REM    2. Si no responde, lo arranca en segundo plano y espera hasta 60 s.
REM    3. Crea/actualiza el modelo `ear-lead-classifier` desde
REM       `scripts\local_ai\Modelfile.classifier` (idempotente).
REM    4. Levanta el microservicio `lead_classifier_local.cjs` en 127.0.0.1:11435.
REM    5. Registra todo en `logs\local_ai_status.log` (cero PII: sólo eventos).
REM
REM  Uso:  scripts\local_ai\run_ollama_engine.bat
REM        scripts\local_ai\run_ollama_engine.bat --skip-model   (no crea modelo)
REM ════════════════════════════════════════════════════════════════════════════

set "SCRIPT_DIR=%~dp0"
for %%I in ("%SCRIPT_DIR%..\..") do set "REPO_ROOT=%%~fI"
set "LOG_FILE=%REPO_ROOT%\logs\local_ai_status.log"
set "MODEL_NAME=ear-lead-classifier"
set "MODELFILE=%SCRIPT_DIR%Modelfile.classifier"
set "SERVICE=%SCRIPT_DIR%lead_classifier_local.cjs"
set "OLLAMA_PORT=11434"
set "SERVICE_PORT=11435"

if not exist "%REPO_ROOT%\logs" mkdir "%REPO_ROOT%\logs"

call :log "launcher_start repo=%REPO_ROOT%"

REM ── 1. ¿Está vivo el daemon? ───────────────────────────────────────────────
call :probe_port %OLLAMA_PORT%
if "!PORT_OPEN!"=="1" (
  call :log "ollama_already_running port=%OLLAMA_PORT%"
) else (
  call :log "ollama_absent port=%OLLAMA_PORT% -> starting"
  where ollama >nul 2>&1
  if errorlevel 1 (
    call :log "WARN ollama_not_in_PATH (instalar Ollama o anadir a PATH); el microservicio arrancara en modo HEURISTIC_FALLBACK"
  ) else (
    start "EAR_OS_OLLAMA" /MIN cmd /c "ollama serve"
    set "WAITED=0"
    :wait_ollama
    call :probe_port %OLLAMA_PORT%
    if "!PORT_OPEN!"=="1" goto :ollama_ready
    if !WAITED! GEQ 60 goto :ollama_timeout
    timeout /t 1 /nobreak >nul
    set /a WAITED+=1
    goto :wait_ollama
    :ollama_timeout
    call :log "WARN ollama_start_timeout waited_s=60"
    goto :after_wait
    :ollama_ready
    call :log "ollama_started waited_s=!WAITED!"
  )
)
:after_wait

REM ── 2. Modelo clasificador (idempotente) ───────────────────────────────────
if /I "%~1"=="--skip-model" (
  call :log "model_skip requested"
) else (
  where ollama >nul 2>&1
  if errorlevel 1 (
    call :log "WARN model_not_created reason=ollama_not_in_PATH"
  ) else (
    if not exist "%MODELFILE%" (
      call :log "ERROR modelfile_missing path=%MODELFILE%"
    ) else (
      ollama create %MODEL_NAME% -f "%MODELFILE%" >> "%LOG_FILE%" 2>&1
      if errorlevel 1 (
        call :log "WARN model_create_failed model=%MODEL_NAME% (revisar logs\local_ai_status.log)"
      ) else (
        call :log "model_ready model=%MODEL_NAME%"
      )
    )
  )
)

REM ── 3. ¿Ya hay microservicio escuchando? ───────────────────────────────────
call :probe_port %SERVICE_PORT%
if "!PORT_OPEN!"=="1" (
  call :log "service_already_running host=127.0.0.1 port=%SERVICE_PORT%"
  goto :report
)

REM ── 4. Levantar el microservicio en segundo plano ──────────────────────────
if not exist "%SERVICE%" (
  call :log "ERROR service_missing path=%SERVICE%"
  goto :report
)
call :log "service_start host=127.0.0.1 port=%SERVICE_PORT%"
start "EAR_OS_LOCAL_AI" /MIN cmd /c "node "%SERVICE%" --port=%SERVICE_PORT% >> "%LOG_FILE%" 2>&1"

set "WAITED=0"
:wait_service
call :probe_port %SERVICE_PORT%
if "!PORT_OPEN!"=="1" (
  call :log "service_ready url=http://127.0.0.1:%SERVICE_PORT%/classify"
  goto :report
)
if !WAITED! GEQ 15 (
  call :log "WARN service_start_timeout waited_s=15"
  goto :report
)
timeout /t 1 /nobreak >nul
set /a WAITED+=1
goto :wait_service

:report
call :log "launcher_end status=OK log=%LOG_FILE%"
echo [EAR OS] Motor local de IA: http://127.0.0.1:%SERVICE_PORT%/classify
echo [EAR OS] Estado en: %LOG_FILE%
exit /b 0

REM ─────────────────────────── SUBRUTINAS ────────────────────────────────────
:probe_port
set "PORT_OPEN=0"
for /f "delims=" %%C in ('powershell -NoProfile -Command "try { $c = New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1', %1); if ($c.Connected) { $c.Close(); '1' } else { '0' } } catch { '0' }"') do set "PORT_OPEN=%%C"
exit /b 0

:log
echo %date% %time% LOCAL_AI %~1>> "%LOG_FILE%"
exit /b 0
