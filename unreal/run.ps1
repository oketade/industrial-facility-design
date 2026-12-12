# ---------------------------------------------------------------------------
# unreal/run.ps1 — runs the Unreal automation without opening anything by hand.
#   powershell -ExecutionPolicy Bypass -File unreal\run.ps1 -Step build
#   powershell -ExecutionPolicy Bypass -File unreal\run.ps1 -Step render
#   powershell -ExecutionPolicy Bypass -File unreal\run.ps1 -Step open     (just open the editor)
# Finds the newest installed UE5 automatically (or pass -Engine "C:\...\UE_5.5").
# ---------------------------------------------------------------------------
param(
  [ValidateSet('build', 'render', 'open')] [string]$Step = 'build',
  [string]$Engine = '',
  [switch]$KeepOpen
)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$project = Join-Path $here 'IndustrialCampus\IndustrialCampus.uproject'

if (-not $Engine) {
  $roots = @("$env:ProgramFiles\Epic Games", 'C:\Epic Games', 'D:\Epic Games', 'D:\Program Files\Epic Games')
  $candidates = foreach ($r in $roots) { if (Test-Path $r) { Get-ChildItem $r -Directory -Filter 'UE_5*' } }
  $Engine = ($candidates | Sort-Object { [version]($_.Name -replace 'UE_', '') } -Descending | Select-Object -First 1).FullName
}
if (-not $Engine) { throw 'Unreal Engine 5 not found. Install it from the Epic Games Launcher (Unreal Engine > Library).' }
$editor = Join-Path $Engine 'Engine\Binaries\Win64\UnrealEditor.exe'
if (-not (Test-Path $editor)) { throw "UnrealEditor.exe not found in $Engine" }
Write-Host "Using $editor"

$env:IFD_QUIT = if ($KeepOpen) { '0' } else { '1' }
$uargs = @("`"$project`"", '-nosplash', '-log')
switch ($Step) {
  'build'  { $uargs += "-ExecutePythonScript=`"$(Join-Path $here 'scripts\build_campus.py')`"" }
  'render' { $uargs += "-ExecutePythonScript=`"$(Join-Path $here 'scripts\render_shots.py')`"" }
  'open'   { $env:IFD_QUIT = '0' }
}
Write-Host "Running step '$Step' (the first run compiles shaders and can take 10-30 minutes)..."
$p = Start-Process -FilePath $editor -ArgumentList $uargs -PassThru -Wait
$log = Join-Path $here 'IndustrialCampus\Saved\Logs\IndustrialCampus.log'
if (Test-Path $log) { Select-String -Path $log -Pattern '\[IFD\]|Error' | Select-Object -Last 60 | ForEach-Object { $_.Line } }
Write-Host "Exit code: $($p.ExitCode)"
