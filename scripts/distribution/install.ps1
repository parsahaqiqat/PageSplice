param([string]$Prefix = (Join-Path $env:LOCALAPPDATA 'PageSplice'), [switch]$Help)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ($Help) { Write-Output 'Install PageSplice without administrator rights: .\install.ps1 [-Prefix C:\absolute\prefix]'; exit 0 }
$version = '@VERSION@'
if (-not [IO.Path]::IsPathRooted($Prefix)) { throw 'Use an absolute install prefix.' }
$Prefix = [IO.Path]::GetFullPath($Prefix).TrimEnd('\')
$source = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\')
if (($Prefix + '\').StartsWith($source + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Choose an install prefix outside this package.' }
$base = Join-Path $Prefix 'share\pagesplice'
$destination = Join-Path $base $version
$bin = Join-Path $Prefix 'bin'
$launcher = Join-Path $bin 'pagesplice.cmd'
foreach ($name in @('pagesplice.exe', 'pagesplice.bat', 'pagesplice.ps1')) {
    if (Test-Path -LiteralPath (Join-Path $bin $name)) { throw "Another command already uses $name in $bin" }
}
if ((Test-Path -LiteralPath $launcher) -and -not ([IO.File]::ReadAllText($launcher).StartsWith('@rem PageSplice managed command'))) { throw "Refusing to replace unrelated command: $launcher" }
if ((Test-Path -LiteralPath $destination) -and -not (Test-Path -LiteralPath (Join-Path $destination '.pagesplice-installed'))) { throw "Unmanaged directory: $destination" }
function Get-PageSpliceSha256([string]$Path) {
    $sha256 = [System.Security.Cryptography.SHA256]::Create()
    try {
        $stream = [IO.File]::OpenRead($Path)
        try { return ([BitConverter]::ToString($sha256.ComputeHash($stream))).Replace('-', '').ToLowerInvariant() }
        finally { $stream.Dispose() }
    } finally { $sha256.Dispose() }
}
foreach ($line in [IO.File]::ReadAllLines((Join-Path $source 'SHA256SUMS'))) {
    if ($line -notmatch '^([a-f0-9]{64})  (.+)$') { throw 'Invalid package checksum record.' }
    $expected = $Matches[1]
    $file = [IO.Path]::GetFullPath((Join-Path $source $Matches[2]))
    if (-not $file.StartsWith($source + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Invalid package checksum path.' }
    if ((Get-PageSpliceSha256 $file) -ne $expected) { throw "Package checksum mismatch: $file" }
}
New-Item -ItemType Directory -Path $base, $bin -Force | Out-Null
$staging = Join-Path $base ('.install-' + [Guid]::NewGuid().ToString('N'))
$backup = Join-Path $base ('.previous-' + [Guid]::NewGuid().ToString('N'))
$temporaryLauncher = Join-Path $bin ('.pagesplice-' + [Guid]::NewGuid().ToString('N') + '.cmd')
$activated = $false
try {
    New-Item -ItemType Directory -Path $staging | Out-Null
    Get-ChildItem -LiteralPath $source -Force | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $staging -Recurse -Force }
    $previousEngine = [Environment]::GetEnvironmentVariable('PAGESPLICE_PDFIUM_PATH', 'Process')
    try {
        $env:PAGESPLICE_PDFIUM_PATH = ''
        $doctor = & (Join-Path $staging 'pagesplice.exe') doctor --json
        if ($LASTEXITCODE -ne 0 -or -not ($doctor | ConvertFrom-Json).ok) { throw 'Bundled PDF engine did not start.' }
    } finally { [Environment]::SetEnvironmentVariable('PAGESPLICE_PDFIUM_PATH', $previousEngine, 'Process') }
    [IO.File]::WriteAllText((Join-Path $staging '.pagesplice-installed'), $version)
    if (Test-Path -LiteralPath $destination) { Move-Item -LiteralPath $destination -Destination $backup }
    Move-Item -LiteralPath $staging -Destination $destination
    $activated = $true
    $shim = "@rem PageSplice managed command`r`n@echo off`r`n`"%~dp0..\share\pagesplice\$version\pagesplice.exe`" %*`r`n"
    [IO.File]::WriteAllText($temporaryLauncher, $shim, [Text.Encoding]::ASCII)
    Move-Item -LiteralPath $temporaryLauncher -Destination $launcher -Force
} catch {
    if ($activated -and (Test-Path -LiteralPath $destination)) { Remove-Item -LiteralPath $destination -Recurse -Force }
    if (Test-Path -LiteralPath $backup) { Move-Item -LiteralPath $backup -Destination $destination }
    throw
} finally {
    if (Test-Path -LiteralPath $staging) { Remove-Item -LiteralPath $staging -Recurse -Force }
    if (Test-Path -LiteralPath $temporaryLauncher) { Remove-Item -LiteralPath $temporaryLauncher -Force }
}
if (Test-Path -LiteralPath $backup) { Remove-Item -LiteralPath $backup -Recurse -Force }
Write-Output "Installed PageSplice $version`n  $launcher"
Write-Output "Add $bin to your user PATH, then open a new terminal. No PATH or agent settings were changed."
Write-Output "Try: pagesplice doctor; pagesplice convert notes.md; pagesplice agent install codex"
Write-Output "Uninstall: & '$destination\uninstall.ps1' -Prefix '$Prefix'"
