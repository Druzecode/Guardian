# Publishes the .NET port to bin\dotnet\ (Release, win-x64, self-contained single file).
# Content\ (textures, fonts, audio, effects.json) is copied next to Guardian.Game.exe.
# Usage: .\publish.ps1 [-FrameworkDependent]
param([switch]$FrameworkDependent)
$ErrorActionPreference = 'Stop'

# dotnet is not always on PATH; fall back to the default install location.
$dotnet = (Get-Command dotnet -ErrorAction SilentlyContinue).Source
if (-not $dotnet) { $dotnet = 'C:\Program Files\dotnet\dotnet.exe' }

$root = $PSScriptRoot
$out = Join-Path $root 'bin\dotnet'
$publishArgs = @('publish', (Join-Path $root 'dotnet\Guardian.Game\Guardian.Game.csproj'),
    '-c', 'Release', '-r', 'win-x64', '-o', $out, '--nologo')
if ($FrameworkDependent) {
    $publishArgs += @('--self-contained', 'false')
} else {
    # Native SDL2/OpenAL libraries are bundled inside the single file and extracted at start-up.
    $publishArgs += @('--self-contained', 'true', '-p:PublishSingleFile=true', '-p:IncludeNativeLibrariesForSelfExtract=true')
}
& $dotnet @publishArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`nPublished to $out"
Write-Host "Run: $out\Guardian.Game.exe   (scores.json and settings.json are written next to the exe)"
