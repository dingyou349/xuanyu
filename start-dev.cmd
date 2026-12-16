@echo off
setlocal EnableExtensions
set "SYS32=%SystemRoot%\System32"
if exist "%SYS32%\chcp.com" "%SYS32%\chcp.com" 65001 >nul 2>nul
title 玄语开发环境 - 热更新
cd /d "%~dp0"

set "NODE_EXE="
for %%I in (node.exe) do if not "%%~$PATH:I"=="" set "NODE_EXE=%%~$PATH:I"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_EXE if defined NVM_SYMLINK if exist "%NVM_SYMLINK%\node.exe" set "NODE_EXE=%NVM_SYMLINK%\node.exe"
if not defined NODE_EXE if exist "%USERPROFILE%\scoop\shims\node.exe" set "NODE_EXE=%USERPROFILE%\scoop\shims\node.exe"
if not defined NODE_EXE goto :missing_node

set "GO_EXE="
for %%I in (go.exe) do if not "%%~$PATH:I"=="" set "GO_EXE=%%~$PATH:I"
if not defined GO_EXE if exist "%ProgramFiles%\Go\bin\go.exe" set "GO_EXE=%ProgramFiles%\Go\bin\go.exe"
if not defined GO_EXE if exist "C:\Go\bin\go.exe" set "GO_EXE=C:\Go\bin\go.exe"
if not defined GO_EXE if exist "%USERPROFILE%\scoop\shims\go.exe" set "GO_EXE=%USERPROFILE%\scoop\shims\go.exe"
if not defined GO_EXE goto :missing_go

set "PYTHON_EXE="
for %%I in (python.exe) do (
    if not defined PYTHON_EXE if not "%%~$PATH:I"=="" (
        echo "%%~$PATH:I" | "%SYS32%\findstr.exe" /I /C:"\WindowsApps\" >nul 2>nul
        if errorlevel 1 set "PYTHON_EXE=%%~$PATH:I"
    )
)
if not defined PYTHON_EXE for %%D in (Python313 Python312 Python311 Python310 Python39) do (
    if not defined PYTHON_EXE if exist "%LOCALAPPDATA%\Programs\Python\%%D\python.exe" set "PYTHON_EXE=%LOCALAPPDATA%\Programs\Python\%%D\python.exe"
)
if not defined PYTHON_EXE for %%D in (Python313 Python312 Python311 Python310 Python39) do (
    if not defined PYTHON_EXE if exist "%ProgramFiles%\%%D\python.exe" set "PYTHON_EXE=%ProgramFiles%\%%D\python.exe"
)
if not defined PYTHON_EXE if exist "%ProgramData%\anaconda3\python.exe" set "PYTHON_EXE=%ProgramData%\anaconda3\python.exe"
if not defined PYTHON_EXE if exist "%USERPROFILE%\scoop\shims\python.exe" set "PYTHON_EXE=%USERPROFILE%\scoop\shims\python.exe"
if not defined PYTHON_EXE goto :missing_python

set "XUANYU_GO_EXE=%GO_EXE%"
set "XUANYU_PYTHON_EXE=%PYTHON_EXE%"

echo [玄语] 正在启动独立开发环境 (前端 Vite HMR + 后端 Go 自动热重载)...
echo [提示] 在资源管理器中双击本文件启动后，进程独立于 Antigravity 客户端，重启客户端不会关闭服务。
echo.

"%NODE_EXE%" "%~dp0scripts\dev-launcher.mjs" %*
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" goto :failed

endlocal
exit /b 0

:missing_node
echo [错误] 未检测到 node.exe，请确认 Node.js 已安装（默认路径 C:\Program Files\nodejs\node.exe）。
pause
endlocal
exit /b 1

:missing_go
echo [错误] 未检测到 go.exe，请确认 Go 工具链已安装（默认路径 C:\Program Files\Go\bin\go.exe）。
pause
endlocal
exit /b 1

:missing_python
echo [错误] 未检测到 python.exe，请确认 Python 3 已安装。
pause
endlocal
exit /b 1

:failed
echo.
echo [错误] 开发环境启动失败或异常退出，退出码: %EXIT_CODE%
pause
endlocal
exit /b %EXIT_CODE%
