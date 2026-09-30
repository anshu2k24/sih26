@echo off
title ORIS - eRTMAC Full Application Stack
echo ======================================================================
echo    Starting ORIS eRTMAC PS121 Full Application Stack
echo    - FastAPI Backend + Dual OCR + RAG Vector Store + Chatbot (Port 8000)
echo    - Isolation Forest ML Model & Sensor Telemetry WebSocket
echo    - Vite + React Operational Console (Port 5173)
echo ======================================================================
echo.

cd /d "%~dp0"
python scripts\run_app.py
pause
