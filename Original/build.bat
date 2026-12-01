@echo off
rem Builds Guardian with MSVC. Usage: build.bat [x86|x64]   (default x64)
rem Output: bin\<arch>\Guardian.exe plus the runtime files; objects go to obj\<arch>\.
setlocal
set ARCH=%1
if "%ARCH%"=="" set ARCH=x64
if /i "%ARCH%"=="x64" (set MACHINE=X64) else if /i "%ARCH%"=="x86" (set MACHINE=X86) else (echo Usage: build.bat [x86^|x64] & exit /b 1)

rem Find the Visual Studio C++ environment script (override by setting VCVARSALL).
if not defined VCVARSALL (
  set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
  if exist "%VSWHERE%" for /f "usebackq delims=" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VCVARSALL=%%i\VC\Auxiliary\Build\vcvarsall.bat"
)
if not defined VCVARSALL if exist "%ProgramFiles%\Microsoft Visual Studio\18\Community\VC\Auxiliary\Build\vcvarsall.bat" set "VCVARSALL=%ProgramFiles%\Microsoft Visual Studio\18\Community\VC\Auxiliary\Build\vcvarsall.bat"
if not defined VCVARSALL (echo Could not find Visual Studio C++ tools. Install "Desktop development with C++" or set VCVARSALL. & exit /b 1)

call "%VCVARSALL%" %ARCH% >nul || exit /b 1
cd /d "%~dp0"
set "BIN=bin\%ARCH%"
set "OBJ=obj\%ARCH%"
if not exist "%BIN%" mkdir "%BIN%"
if not exist "%OBJ%" mkdir "%OBJ%"

rc /nologo /d _MBCS /fo "%OBJ%\Script1.res" Script1.rc || exit /b 2
cl /nologo /W3 /EHsc /Od /Zi /D_CRT_SECURE_NO_WARNINGS /D WIN32 /D _WINDOWS /D _MBCS /Fo"%OBJ%\\" /Fd"%OBJ%\\" /Fe"%BIN%\Guardian.exe" Guardian.cpp HighScores.cpp Player.cpp RANDOM.CPP Rock.cpp Rocks.cpp Shot.cpp Shots.cpp "%OBJ%\Script1.res" /link /subsystem:windows /machine:%MACHINE% htmlhelp.lib comctl32.lib winmm.lib user32.lib gdi32.lib kernel32.lib comdlg32.lib advapi32.lib shell32.lib || exit /b 3

rem Runtime files are opened relative to the working directory. Keep an existing scores.xml so scores survive rebuilds.
for %%f in ("Guardian Music.wav" Shot.wav Hit.WAV GuardianHelp.chm) do copy /y "%%~f" "%BIN%\" >nul
if not exist "%BIN%\scores.xml" copy "scores.xml" "%BIN%\" >nul
echo.
echo Built %BIN%\Guardian.exe  (run it from inside %BIN%)
