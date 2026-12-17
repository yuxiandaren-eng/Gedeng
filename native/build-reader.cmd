@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" goto :missing
set "VSPATH="
for /f "usebackq delims=" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 Microsoft.VisualStudio.Component.VC.CMake.Project -property installationPath`) do set "VSPATH=%%i"
if not defined VSPATH goto :missing
call "%VSPATH%\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
set "VSCM=%VSPATH%\Common7\IDE\CommonExtensions\Microsoft\CMake"
set "PATH=%VSCM%\CMake\bin;%VSCM%\Ninja;%PATH%"
set "PROCESSOR_ARCHITECTURE=AMD64"
set "VSLANG=1033"
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_TRY_COMPILE_CONFIGURATION=Release -DCMAKE_C_FLAGS_DEBUG=/Z7 -DCMAKE_CXX_FLAGS_DEBUG=/Z7 || exit /b 2
cmake --build build --target gedeng_reader --parallel 4 || exit /b 3
if not exist "build\gedeng_reader.dll" exit /b 4
echo Built %CD%\build\gedeng_reader.dll
exit /b 0

:missing
echo Install Visual Studio 2022 with C++ x64 build tools and CMake tools.
exit /b 1
