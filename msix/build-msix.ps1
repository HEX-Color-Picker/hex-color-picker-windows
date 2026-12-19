# Packs the release build into an MSIX for the Microsoft Store.
# The Store signs the package itself, so no certificate is needed here.
#
# Needs (from Partner Center > your app > Product identity):
#   $env:MSIX_IDENTITY_NAME          Package/Identity/Name
#   $env:MSIX_PUBLISHER              Package/Identity/Publisher   (CN=...)
#   $env:MSIX_PUBLISHER_DISPLAY_NAME Package/Properties/PublisherDisplayName
#
# Run after `npx tauri build`, from the repository root:  ./msix/build-msix.ps1
$ErrorActionPreference = 'Stop'

foreach ($v in 'MSIX_IDENTITY_NAME', 'MSIX_PUBLISHER', 'MSIX_PUBLISHER_DISPLAY_NAME') {
  if (-not [Environment]::GetEnvironmentVariable($v)) { throw "Set $v (see the comment at the top of this script)." }
}

$conf = Get-Content src-tauri/tauri.conf.json -Raw | ConvertFrom-Json
$version = "$($conf.version).0"          # MSIX needs four parts: 0.1.1 -> 0.1.1.0

$layout = 'target-msix/layout'
Remove-Item target-msix -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$layout/Assets" | Out-Null

Copy-Item src-tauri/target/release/hex-color-picker.exe $layout/
Copy-Item src-tauri/icons/StoreLogo.png, src-tauri/icons/Square44x44Logo.png, src-tauri/icons/Square150x150Logo.png "$layout/Assets/"

$manifest = Get-Content msix/AppxManifest.xml -Raw
$manifest = $manifest.Replace('__IDENTITY_NAME__', $env:MSIX_IDENTITY_NAME).
                      Replace('__PUBLISHER__', [Security.SecurityElement]::Escape($env:MSIX_PUBLISHER)).
                      Replace('__PUBLISHER_DISPLAY_NAME__', [Security.SecurityElement]::Escape($env:MSIX_PUBLISHER_DISPLAY_NAME)).
                      Replace('__VERSION__', $version)
Set-Content "$layout/AppxManifest.xml" $manifest -Encoding utf8

$makeappx = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\*\x64\makeappx.exe' |
  Sort-Object FullName -Descending | Select-Object -First 1
if (-not $makeappx) { throw 'makeappx.exe not found: install the Windows 10/11 SDK.' }

$out = "target-msix/HEX-Color-Picker_${version}_x64.msix"
& $makeappx.FullName pack /d $layout /p $out /o
if ($LASTEXITCODE) { throw "makeappx failed ($LASTEXITCODE)" }
Write-Host "MSIX: $out"
