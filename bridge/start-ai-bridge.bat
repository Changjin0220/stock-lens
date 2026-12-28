@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 시그마렌즈 AI 연결
node ai-bridge.mjs
pause
