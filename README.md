# INKFRAME 0.5.10
Open this directory as the repository. Projects, library, history and runtime files live in the sibling Workspace. Keep E:\INKFRAME-Studio\Engine for ComfyUI and Python. Close the tray app before rebuilding. In PowerShell from E:\INKFRAME-Studio\Dev run

~~~powershell
& E:\INKFRAME-Studio\Engine\.venv\Scripts\python.exe -B src/build.py
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /win32icon:assets\ink.ico /out:INKFRAME.exe Launcher.cs
~~~

Run INKFRAME.exe. The Desktop copy uses this folder too. Reinstall that copy after changing Launcher.cs. Edit src files, never generated v058/index.html.
