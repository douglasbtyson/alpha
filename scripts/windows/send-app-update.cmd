@echo off
rem Sends the iPhone app's latest changes as a quick update, with Expo's production environment.
rem Usage: scripts\windows\send-app-update.cmd "what changed"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0send-app-update.ps1" %*
