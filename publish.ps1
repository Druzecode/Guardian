# Publishes Guardian as a self-contained folder for one runtime (default win-x64).
# Output: bin\publish\<runtime>\ holds Guardian.Game (the executable), its native libraries and Content\ beside it.
# Usage: .\publish.ps1 [-Runtime win-x64|linux-x64|osx-x64|osx-arm64]
param(
    [ValidateSet('win-x64', 'linux-x64', 'osx-x64', 'osx-arm64')]
    [string]$Runtime = 'win-x64'
)
$ErrorActionPreference = 'Stop'

# dotnet is not always on PATH; fall back to the default install location.
$dotnet = (Get-Command dotnet -ErrorAction SilentlyContinue).Source
if (-not $dotnet) { $dotnet = 'C:\Program Files\dotnet\dotnet.exe' }

$root = $PSScriptRoot
$out = Join-Path $root "bin\publish\$Runtime"
$project = Join-Path $root 'Guardian.Game\Guardian.Game.csproj'

& $dotnet publish $project -c Release -r $Runtime --self-contained true -o $out --nologo
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`nPublished $Runtime to $out"
Write-Host "Run: $out\Guardian.Game.exe (Windows) or $out/Guardian.Game (Linux, macOS)"
