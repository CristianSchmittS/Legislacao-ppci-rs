@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Coletando legislacao do CBMRS e baixando os PDFs...
python coletor\coletar.py --baixar Legislacao_CBMRS
if errorlevel 9009 py coletor\coletar.py --baixar Legislacao_CBMRS
echo.
echo PDFs na pasta Legislacao_CBMRS. Lista em docs\legislacao.json
pause
