@echo off
rem Envia os relatorios para a nuvem do portal. Edite o token e o caminho abaixo; agende no Agendador de Tarefas (LEIA-ME-NUVEM.md).
set BLOB_READ_WRITE_TOKEN=COLE_AQUI_O_TOKEN
node "%~dp0sincronizar.js" "C:\Users\puxad\OneDrive\Claude+\dados" >> "%~dp0sincronizar.log" 2>&1
