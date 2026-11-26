param(
    [string]$CoreSource,
    [string]$JavaHome = 'C:\Program Files\Java\jdk-17'
)
$ErrorActionPreference = 'Stop'
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if (-not (Test-Path -LiteralPath (Join-Path $JavaHome 'bin\java.exe') -PathType Leaf)) {
    throw 'Java 17+ required for reference comparisons; supply -JavaHome'
}
$python = (Get-Command python -ErrorAction Stop).Source
if ($CoreSource) {
    & $python (Join-Path $PSScriptRoot 'import-core.py') --source $CoreSource --workspace $workspace
    if ($LASTEXITCODE -ne 0) { throw 'Core import failed' }
} elseif (-not (Test-Path -LiteralPath (Join-Path $workspace '.runtime\active-core.json') -PathType Leaf)) {
    throw 'Supply -CoreSource with the verified installed embedded-runtime directory'
}
Write-Host 'Reference core prepared. Use scripts/start-local.ps1 -CoreOnly for comparisons; see README.md for Web startup.'
