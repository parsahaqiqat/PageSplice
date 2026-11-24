param([string]$Prefix = (Join-Path $env:LOCALAPPDATA 'PageSplice'), [switch]$Help)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ($Help) { Write-Output 'Remove a managed CLI install: .\uninstall.ps1 [-Prefix C:\absolute\prefix]. Documents and skills are kept.'; exit 0 }
$version = '@VERSION@'
if (-not [IO.Path]::IsPathRooted($Prefix)) { throw 'Use an absolute install prefix.' }
$Prefix = [IO.Path]::GetFullPath($Prefix).TrimEnd('\')
$destination = Join-Path $Prefix "share\pagesplice\$version"
$marker = Join-Path $destination '.pagesplice-installed'
if (-not (Test-Path -LiteralPath $marker) -or [IO.File]::ReadAllText($marker).Trim() -ne $version) { throw 'No managed PageSplice installation at this prefix.' }
$launcher = Join-Path $Prefix 'bin\pagesplice.cmd'
if (Test-Path -LiteralPath $launcher) {
    $text = [IO.File]::ReadAllText($launcher)
    if ($text.StartsWith('@rem PageSplice managed command') -and $text.Contains("\share\pagesplice\$version\pagesplice.exe")) { Remove-Item -LiteralPath $launcher -Force }
}
Remove-Item -LiteralPath $destination -Recurse -Force
Write-Output "Removed PageSplice $version. Documents, agent skills and PATH were kept."
