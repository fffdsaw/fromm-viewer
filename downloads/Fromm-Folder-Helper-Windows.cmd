@echo off
rem Fromm Viewer folder helper installer (Windows, current user, no admin rights).
setlocal
set "FROMM_SELF=%~f0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:FROMM_SELF,[Text.Encoding]::UTF8);$m='##'+'FROMM-PS'+'##';Invoke-Expression $t.Substring($t.IndexOf($m)+$m.Length)"
echo.
pause
exit /b
##FROMM-PS##
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$root = $env:FROMM_FOLDER_HELPER_INSTALL_ROOT
if (-not $root) { $root = Join-Path $env:LOCALAPPDATA 'FrommViewer\FolderHelper' }
New-Item -ItemType Directory -Force -Path $root | Out-Null
$helper = @'
# Fromm Viewer folder helper for Windows (Chrome/Edge native messaging host).
# One request per launch: read one message from Chrome, answer once, exit.
# It only opens Explorer inside folders the user linked by choosing them here,
# and a folder is linked only when the page's marker file in it matches.
# Once it matches, the marker file is marked hidden (Explorer shows a name that
# starts with a dot; Finder hides it).
# Windows PowerShell 5.1 compatible. Saved with a UTF-8 BOM for the Korean text.
$ErrorActionPreference = 'Stop'
$HelperVersion = '1.0.1'
$MarkerName = '.fromm-viewer-folder'

function Get-ConfigDir {
  if ($env:FROMM_FOLDER_HELPER_HOME) { return $env:FROMM_FOLDER_HELPER_HOME }
  return (Join-Path $env:LOCALAPPDATA 'FrommViewer\FolderHelper')
}

function Read-Exactly([System.IO.Stream]$stream, [int]$count) {
  $buffer = New-Object byte[] $count
  $offset = 0
  while ($offset -lt $count) {
    $read = $stream.Read($buffer, $offset, $count - $offset)
    if ($read -le 0) { return $null }
    $offset += $read
  }
  return ,$buffer
}

function Read-Message {
  $stdin = [Console]::OpenStandardInput()
  $header = Read-Exactly $stdin 4
  if ($null -eq $header) { return $null }
  $length = [BitConverter]::ToInt32($header, 0)
  if ($length -le 0 -or $length -gt 65536) { return $null }
  $body = Read-Exactly $stdin $length
  if ($null -eq $body) { return $null }
  return ([System.Text.Encoding]::UTF8.GetString($body) | ConvertFrom-Json)
}

function Write-Message($value) {
  $json = $value | ConvertTo-Json -Compress -Depth 4
  $body = [System.Text.Encoding]::UTF8.GetBytes($json)
  $stdout = [Console]::OpenStandardOutput()
  $stdout.Write([BitConverter]::GetBytes([int]$body.Length), 0, 4)
  $stdout.Write($body, 0, $body.Length)
  $stdout.Flush()
}

function Read-Folders {
  $file = Join-Path (Get-ConfigDir) 'folders.json'
  $map = @{}
  if (Test-Path -LiteralPath $file) {
    try {
      $saved = [System.IO.File]::ReadAllText($file, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
      foreach ($p in $saved.PSObject.Properties) { if ($p.Value -is [string]) { $map[$p.Name] = $p.Value } }
    } catch {}
  }
  return $map
}

function Save-Folders($map) {
  $dir = Get-ConfigDir
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $json = ([pscustomobject]$map) | ConvertTo-Json -Depth 2
  [System.IO.File]::WriteAllText((Join-Path $dir 'folders.json'), $json, (New-Object System.Text.UTF8Encoding $false))
}

function Test-FolderId($id) { return ($id -is [string]) -and ($id -cmatch '^[0-9a-f]{32}$') }

function Test-Marker([string]$folder, [string]$id) {
  $marker = Join-Path $folder $MarkerName
  if (-not (Test-Path -LiteralPath $marker -PathType Leaf)) { return $false }
  try {
    $text = [System.IO.File]::ReadAllText($marker, [System.Text.Encoding]::UTF8)
    if ($text.Length -gt 4096) { return $false }
    return (($text | ConvertFrom-Json).id -ceq $id)
  } catch { return $false }
}

# The page's marker in a folder that matched: hidden, so Explorer shows it only with
# hidden items on (user report 2026-12-21). Best effort: a file that cannot be changed stays as it is.
function Hide-Marker([string]$folder) {
  try {
    $marker = Get-Item -LiteralPath (Join-Path $folder $MarkerName) -Force
    $hidden = [System.IO.FileAttributes]::Hidden
    if (($marker.Attributes -band $hidden) -ne $hidden) { $marker.Attributes = $marker.Attributes -bor $hidden }
  } catch {}
}

function Show-Note([string]$text) {
  if ($env:FROMM_FOLDER_HELPER_TEST_PICK) { return }
  Add-Type -AssemblyName System.Windows.Forms
  [void][System.Windows.Forms.MessageBox]::Show($text, 'Fromm Viewer')
}

function Select-Folder([string]$name) {
  if ($env:FROMM_FOLDER_HELPER_TEST_PICK) {
    $pick = @($env:FROMM_FOLDER_HELPER_TEST_PICK -split '\|')
    $script:testPick = [int]$script:testPick
    if ($script:testPick -ge $pick.Count -or $pick[$script:testPick] -eq '') { return $null }
    $value = $pick[$script:testPick]; $script:testPick++
    return $value
  }
  Add-Type -AssemblyName System.Windows.Forms
  $owner = New-Object System.Windows.Forms.Form
  $owner.TopMost = $true; $owner.ShowInTaskbar = $false; $owner.Opacity = 0
  $owner.StartPosition = 'CenterScreen'
  $owner.Show(); $owner.Activate()
  $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
  $dialog.Description = "Fromm Viewer 저장 폴더를 골라주세요: $name"
  $dialog.ShowNewFolderButton = $false
  try {
    if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { return $dialog.SelectedPath }
    return $null
  } finally { $owner.Close(); $dialog.Dispose() }
}

function Test-PathPart($part) {
  if (-not ($part -is [string]) -or $part.Length -lt 1 -or $part.Length -gt 255) { return $false }
  if ($part -eq '.' -or $part -eq '..') { return $false }
  return -not ($part -match '[\\/:*?"<>|\x00-\x1f]')
}

function Open-Explorer([string]$target, [bool]$select) {
  if ($env:FROMM_FOLDER_HELPER_TEST_NO_OPEN) { return }
  if ($select) { Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$target`"" }
  else { Start-Process -FilePath 'explorer.exe' -ArgumentList "`"$target`"" }
}

function Invoke-Link($request) {
  if (-not (Test-FolderId $request.folderId)) { return @{ ok = $false; code = 'BAD_REQUEST' } }
  $name = [string]$request.name
  if ($name.Length -gt 255) { $name = $name.Substring(0, 255) }
  for ($attempt = 0; $attempt -lt 3; $attempt++) {
    $picked = Select-Folder $name
    if (-not $picked) { return @{ ok = $false; code = 'CANCELLED' } }
    $picked = [System.IO.Path]::GetFullPath($picked)
    if (Test-Marker $picked $request.folderId) {
      Hide-Marker $picked
      $map = Read-Folders
      $map[$request.folderId] = $picked
      Save-Folders $map
      return @{ ok = $true }
    }
    Show-Note "고른 폴더가 Fromm Viewer 저장 폴더($name)가 아니에요. 다시 골라주세요."
  }
  return @{ ok = $false; code = 'MISMATCH' }
}

function Invoke-Reveal($request) {
  if (-not (Test-FolderId $request.folderId)) { return @{ ok = $false; code = 'BAD_REQUEST' } }
  if (-not ($request.path -is [array])) { return @{ ok = $false; code = 'BAD_REQUEST' } }
  $parts = @($request.path)
  if ($parts.Count -gt 32) { return @{ ok = $false; code = 'BAD_REQUEST' } }
  foreach ($part in $parts) { if (-not (Test-PathPart $part)) { return @{ ok = $false; code = 'BAD_REQUEST' } } }
  $map = Read-Folders
  $root = $map[$request.folderId]
  if (-not $root) { return @{ ok = $false; code = 'NOT_LINKED' } }
  # Moved or replaced folders must be linked again.
  if (-not (Test-Marker $root $request.folderId)) { return @{ ok = $false; code = 'NOT_LINKED' } }
  Hide-Marker $root
  $rootFull = [System.IO.Path]::GetFullPath($root).TrimEnd('\', '/')
  $target = $rootFull
  foreach ($part in $parts) { $target = Join-Path $target $part }
  $target = [System.IO.Path]::GetFullPath($target)
  $separator = [System.IO.Path]::DirectorySeparatorChar
  if ($target -ne $rootFull -and -not $target.StartsWith($rootFull + $separator, [System.StringComparison]::OrdinalIgnoreCase)) { return @{ ok = $false; code = 'BAD_REQUEST' } }
  if (Test-Path -LiteralPath $target -PathType Leaf) {
    Open-Explorer $target $true
    return @{ ok = $true; selected = $true; opened = $(if ($env:FROMM_FOLDER_HELPER_TEST_NO_OPEN) { $target } else { $null }) }
  }
  # The file is gone: open the deepest folder that still exists.
  $folder = $target
  while ($folder.Length -gt $rootFull.Length -and -not (Test-Path -LiteralPath $folder -PathType Container)) { $folder = Split-Path -Parent $folder }
  Open-Explorer $folder $false
  return @{ ok = $true; selected = $false; opened = $(if ($env:FROMM_FOLDER_HELPER_TEST_NO_OPEN) { $folder } else { $null }) }
}

$response = @{ ok = $false; code = 'BAD_REQUEST' }
try {
  $request = Read-Message
  if ($null -ne $request) {
    switch ([string]$request.op) {
      'hello' { $response = @{ ok = $true; version = $HelperVersion; platform = 'windows' } }
      'link' { $response = Invoke-Link $request }
      'reveal' { $response = Invoke-Reveal $request }
    }
  }
} catch { $response = @{ ok = $false; code = 'HELPER_ERROR' } }
if ($response.ContainsKey('opened') -and $null -eq $response.opened) { $response.Remove('opened') }
Write-Message $response
'@
[System.IO.File]::WriteAllText((Join-Path $root 'folder-helper.ps1'), $helper, (New-Object System.Text.UTF8Encoding $true))
$launcher = "@echo off" + [char]13 + [char]10 + 'powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -File "%~dp0folder-helper.ps1" %*' + [char]13 + [char]10
[System.IO.File]::WriteAllText((Join-Path $root 'folder-host.cmd'), $launcher, [System.Text.Encoding]::ASCII)
$manifestFile = Join-Path $root 'com.fromm.viewer.folder.json'
$manifest = [ordered]@{ name = 'com.fromm.viewer.folder'; description = 'Fromm Viewer folder helper'; path = (Join-Path $root 'folder-host.cmd'); type = 'stdio'; allowed_origins = @('chrome-extension://emaebcomffbnmhnpeacgclckjgoedopn/') }
[System.IO.File]::WriteAllText($manifestFile, ($manifest | ConvertTo-Json -Depth 3), (New-Object System.Text.UTF8Encoding $false))
if (-not $env:FROMM_FOLDER_HELPER_SKIP_REGISTRY) {
  foreach ($browser in @('Google\Chrome', 'Microsoft\Edge', 'BraveSoftware\Brave-Browser', 'Chromium')) {
    $key = "HKCU:\Software\$browser\NativeMessagingHosts\com.fromm.viewer.folder"
    New-Item -Path $key -Force | Out-Null
    Set-Item -Path $key -Value $manifestFile
  }
}
Write-Host ''
Write-Host '폴더 바로 열기 도우미를 설치했어요. Fromm Viewer로 돌아가면 자동으로 연결돼요.'
Write-Host '(Installed the Fromm Viewer folder helper. You can close this window.)'
