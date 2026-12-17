@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
set "TOOLSET="
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if exist "%VSWHERE%" for /f "usebackq tokens=*" %%I in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "TOOLSET=%%I\VC\Auxiliary\Build\vcvars64.bat"
if not defined TOOLSET if exist "%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" set "TOOLSET=%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
if not defined TOOLSET goto missing
call "%TOOLSET%" >nul || goto missing
where rc.exe >nul 2>&1 || goto missing
set "TEMP=%CD%\build"
set "TMP=%TEMP%"
rc.exe /nologo /fo build\app.res desktop\app.rc || exit /b 16
cl.exe /nologo /std:c++17 /utf-8 /DNDEBUG /MT /W4 /EHsc /guard:cf /O2 /Ibuild\sdk\build\native\include /Fobuild\gedeng.obj /Febuild\Gedeng.exe desktop\app.cpp build\app.res build\sdk\build\native\x64\WebView2LoaderStatic.lib user32.lib gdi32.lib shell32.lib advapi32.lib ole32.lib oleaut32.lib shlwapi.lib dwmapi.lib version.lib uuid.lib /link /Brepro /SUBSYSTEM:WINDOWS /MANIFEST:NO /DYNAMICBASE /NXCOMPAT /GUARD:CF /CETCOMPAT /OPT:REF /OPT:ICF /INCREMENTAL:NO
exit /b %errorlevel%
:missing
echo Install Visual Studio 2022 Build Tools with the Desktop development with C++ workload, MSVC x64 and Windows SDK.
exit /b 14
