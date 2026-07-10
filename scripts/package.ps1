$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$release = Join-Path $root "release"
$package = Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json
$version = $package.version
if (Test-Path -LiteralPath $release) { Remove-Item -LiteralPath $release -Recurse -Force }
New-Item -ItemType Directory -Path $release | Out-Null
Compress-Archive -Path (Join-Path $root "dist-chrome\*") -DestinationPath (Join-Path $release "libby-page-exporter-$version-chrome.zip")
Compress-Archive -Path (Join-Path $root "dist-firefox\*") -DestinationPath (Join-Path $release "libby-page-exporter-$version-firefox.zip")
Write-Output "Created release archives in $release"
