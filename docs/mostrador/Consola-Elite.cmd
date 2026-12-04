@echo off
rem Opens the Elite console in its own window with sound allowed from the start, so the
rem speaker announces new orders without anyone tapping the page after a restart.
rem It uses its own browser profile: the setting applies even if Chrome is already open.
rem The first time, sign in to the console once; the session is remembered.

set "URL=https://xn--lit-9lad.com/admin"
set "PROFILE=%LOCALAPPDATA%\EliteConsola"
set "BROWSER="

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

if not defined BROWSER (
  echo No encontre Chrome ni Edge en este computador.
  pause
  exit /b 1
)

start "" "%BROWSER%" --user-data-dir="%PROFILE%" --autoplay-policy=no-user-gesture-required --no-first-run --app=%URL%
