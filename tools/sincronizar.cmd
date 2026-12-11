@echo off
rem Envia os relatorios para a nuvem do portal. Agende no Agendador de Tarefas (LEIA-ME-NUVEM.md).
rem O token NAO fica neste arquivo (o repositorio e publico). Grave uma vez, so neste computador, no Prompt de Comando:
rem   setx BLOB_READ_WRITE_TOKEN "cole_o_token_aqui"
rem Depois feche e abra o Agendador para ele enxergar a variavel. Ajuste o caminho da pasta abaixo se mudar.
if "%BLOB_READ_WRITE_TOKEN%"=="" (
  echo %date% %time% - Falta o token: rode setx BLOB_READ_WRITE_TOKEN "..." uma vez neste computador. >> "%~dp0sincronizar.log"
  exit /b 1
)
node "%~dp0sincronizar.js" "C:\Users\puxad\OneDrive\Claude+\dados" >> "%~dp0sincronizar.log" 2>&1
