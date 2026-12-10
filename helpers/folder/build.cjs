'use strict';
// Builds the two one-time installers from the helper sources:
//   downloads/Fromm-Folder-Helper-Mac.zip   (Fromm-Folder-Helper-Install.command inside, executable)
//   downloads/Fromm-Folder-Helper-Windows.cmd
// Output is byte-for-byte reproducible; `node helpers/folder/build.cjs --check`
// fails when the committed installers are out of date.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const here = __dirname;
const HOST = 'com.fromm.viewer.folder';
const manifest = JSON.parse(fs.readFileSync(path.join(here, '../../chrome_extension/manifest.json'), 'utf8'));
const EXTENSION_ID = [...crypto.createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32)]
  .map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');
const ORIGIN = `chrome-extension://${EXTENSION_ID}/`;

const helperJs = fs.readFileSync(path.join(here, 'folder-helper.js'), 'utf8').replace(/\r\n/g, '\n');
const helperPs = fs.readFileSync(path.join(here, 'folder-helper.ps1'), 'utf8').replace(/^\uFEFF/, '').replace(/\r?\n/g, '\r\n');
for (const [name, text, end] of [['folder-helper.js', helperJs, 'FROMM_HELPER_JS'], ['folder-helper.ps1', helperPs, "'@"]])
  if (text.split(/\r?\n/).some(line => line === end || line.startsWith(end))) throw new Error(`${name} contains the installer delimiter ${end}`);

function macInstaller() {
  return `#!/bin/bash
# Fromm Viewer: 폴더 바로 열기 도우미 설치 (Mac). 한 번만 실행하면 됩니다.
# Writes the helper to ~/Library/Application Support/FrommViewer/FolderHelper and
# registers it for Chrome, Edge, Brave and Chromium (current user only).
set -euo pipefail
SUPPORT="\${FROMM_FOLDER_HELPER_INSTALL_ROOT:-$HOME/Library/Application Support}"
DIR="$SUPPORT/FrommViewer/FolderHelper"
mkdir -p "$DIR"
cat > "$DIR/folder-helper.js" <<'FROMM_HELPER_JS'
${helperJs.replace(/\n$/, '')}
FROMM_HELPER_JS
cat > "$DIR/folder-host.sh" <<'FROMM_HELPER_SH'
#!/bin/bash
exec /usr/bin/osascript -l JavaScript "$(dirname "$0")/folder-helper.js" "$@"
FROMM_HELPER_SH
chmod 755 "$DIR/folder-host.sh"
MANIFEST="{
  \\"name\\": \\"${HOST}\\",
  \\"description\\": \\"Fromm Viewer folder helper\\",
  \\"path\\": \\"$DIR/folder-host.sh\\",
  \\"type\\": \\"stdio\\",
  \\"allowed_origins\\": [\\"${ORIGIN}\\"]
}"
registered=0
for browser in "Google/Chrome" "Google/Chrome Beta" "Microsoft Edge" "BraveSoftware/Brave-Browser" "Chromium"; do
  if [ -d "$SUPPORT/$browser" ] || [ "$browser" = "Google/Chrome" ]; then
    mkdir -p "$SUPPORT/$browser/NativeMessagingHosts"
    printf '%s\\n' "$MANIFEST" > "$SUPPORT/$browser/NativeMessagingHosts/${HOST}.json"
    registered=$((registered + 1))
  fi
done
echo ""
echo "폴더 바로 열기 도우미를 설치했어요 (브라우저 \${registered}곳)."
echo "Fromm Viewer로 돌아가면 자동으로 연결돼요. 이 창은 닫아도 됩니다."
`;
}

function windowsInstaller() {
  const body = `$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$root = $env:FROMM_FOLDER_HELPER_INSTALL_ROOT
if (-not $root) { $root = Join-Path $env:LOCALAPPDATA 'FrommViewer\\FolderHelper' }
New-Item -ItemType Directory -Force -Path $root | Out-Null
$helper = @'
${helperPs.replace(/\r\n$/, '')}
'@
[System.IO.File]::WriteAllText((Join-Path $root 'folder-helper.ps1'), $helper, (New-Object System.Text.UTF8Encoding $true))
$launcher = "@echo off" + [char]13 + [char]10 + 'powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -File "%~dp0folder-helper.ps1" %*' + [char]13 + [char]10
[System.IO.File]::WriteAllText((Join-Path $root 'folder-host.cmd'), $launcher, [System.Text.Encoding]::ASCII)
$manifestFile = Join-Path $root '${HOST}.json'
$manifest = [ordered]@{ name = '${HOST}'; description = 'Fromm Viewer folder helper'; path = (Join-Path $root 'folder-host.cmd'); type = 'stdio'; allowed_origins = @('${ORIGIN}') }
[System.IO.File]::WriteAllText($manifestFile, ($manifest | ConvertTo-Json -Depth 3), (New-Object System.Text.UTF8Encoding $false))
if (-not $env:FROMM_FOLDER_HELPER_SKIP_REGISTRY) {
  foreach ($browser in @('Google\\Chrome', 'Microsoft\\Edge', 'BraveSoftware\\Brave-Browser', 'Chromium')) {
    $key = "HKCU:\\Software\\$browser\\NativeMessagingHosts\\${HOST}"
    New-Item -Path $key -Force | Out-Null
    Set-Item -Path $key -Value $manifestFile
  }
}
Write-Host ''
Write-Host '폴더 바로 열기 도우미를 설치했어요. Fromm Viewer로 돌아가면 자동으로 연결돼요.'
Write-Host '(Installed the Fromm Viewer folder helper. You can close this window.)'
`;
  // cmd.exe runs only the ASCII lines up to "exit /b"; PowerShell runs the rest.
  const head = [
    '@echo off',
    'rem Fromm Viewer folder helper installer (Windows, current user, no admin rights).',
    'setlocal',
    'set "FROMM_SELF=%~f0"',
    'powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:FROMM_SELF,[Text.Encoding]::UTF8);$m=\'##\'+\'FROMM-PS\'+\'##\';Invoke-Expression $t.Substring($t.IndexOf($m)+$m.Length)"',
    'echo.',
    'pause',
    'exit /b',
    '##FROMM-PS##',
  ].join('\r\n');
  return head + '\r\n' + body.replace(/\r?\n/g, '\r\n');
}

// Minimal stored (uncompressed) ZIP with Unix permissions, fixed timestamp.
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const { name, data, mode } of entries) {
    const nameBuf = Buffer.from(name, 'utf8'), crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(10, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10); local.writeUInt16LE(0x5a21, 12); // 2025-01-01 00:00
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(0x0314, 4); central.writeUInt16LE(10, 6); central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10); central.writeUInt16LE(0, 12); central.writeUInt16LE(0x5a21, 14);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28); central.writeUInt32LE(((0o100000 | mode) << 16) >>> 0, 38); central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, data); centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const central = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, end]);
}

const outputs = {
  '../../downloads/Fromm-Folder-Helper-Mac.zip': zip([{ name: 'Fromm-Folder-Helper-Install.command', data: Buffer.from(macInstaller(), 'utf8'), mode: 0o755 }]),
  '../../downloads/Fromm-Folder-Helper-Windows.cmd': Buffer.from(windowsInstaller(), 'utf8'),
};
module.exports = { EXTENSION_ID, HOST, macInstaller, windowsInstaller, outputs };

if (require.main === module) {
  const check = process.argv.includes('--check');
  let stale = [];
  for (const [file, data] of Object.entries(outputs)) {
    const target = path.join(here, file);
    if (check) { if (!fs.existsSync(target) || !fs.readFileSync(target).equals(data)) stale.push(file); continue; }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
    console.log(`${file} ${data.length} bytes`);
  }
  if (stale.length) { console.error(`Out of date: ${stale.join(', ')}. Run node helpers/folder/build.cjs`); process.exitCode = 1; }
}
