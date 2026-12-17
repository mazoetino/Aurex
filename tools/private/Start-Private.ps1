#Requires -Version 5.1
param([switch]$Bridge, [switch]$OpenJarvis, [switch]$MemoryOnly)
$ErrorActionPreference = 'Stop'
function Resolve-AurexProgram([string]$Name, [string]$Fallback) {
 if (Test-Path -LiteralPath $Fallback -PathType Leaf) { return $Fallback }
 return (Get-Command $Name -CommandType Application | Select-Object -First 1).Source
}
$node = Resolve-AurexProgram 'node.exe' "$env:ProgramFiles\nodejs\node.exe"
if (($OpenJarvis -and $Bridge) -or ($MemoryOnly -and ($Bridge -or $OpenJarvis))) { throw 'Choose one mode.' }
if (!$MemoryOnly) { $ollama = Resolve-AurexProgram 'ollama.exe' "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" }
$server = $null
if ([int]((& $node --version).Trim().TrimStart('v').Split('.')[0]) -lt 22) { throw 'Install Node.js 22 or newer.' }
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_HOST = '127.0.0.1:11439'
if ($OpenJarvis) {
 $jarvis = (Get-Command jarvis.exe -CommandType Application | Select-Object -First 1).Source
 $env:OLLAMA_HOST = '127.0.0.1:11434'

 foreach ($port in 11434,8765) {
  if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) { throw "Port $port busy. Exit Ollama and OpenJarvis first." }
 }
}
$env:OLLAMA_NUM_PARALLEL = '1'
$env:OLLAMA_MAX_LOADED_MODELS = '1'
$env:AUREX_PRIVATE_DIR = Join-Path $env:LOCALAPPDATA 'AurexPrivate'
New-Item -Type Directory -Path $env:AUREX_PRIVATE_DIR -Force | Out-Null
$keyPath = Join-Path $env:AUREX_PRIVATE_DIR 'memory.key'
Add-Type -AssemblyName System.Security
$scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser
$sessionFile = Join-Path $env:AUREX_PRIVATE_DIR 'session.lock'
$sessionGuard = $null
try {
if (!$OpenJarvis) {
 try { $sessionGuard = [IO.File]::Open($sessionFile, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None) }
 catch { throw 'Cannot open private memory. Close other AUREX Private sessions and check folder access.' }
}
if (!$MemoryOnly) {
 if (!$OpenJarvis -and (Get-NetTCPConnection -State Listen -LocalPort 11439 -ErrorAction SilentlyContinue)) { throw 'Port 11439 is busy. Close the existing session first.' }
 $server = Start-Process -FilePath $ollama -ArgumentList 'serve' -PassThru -WindowStyle Hidden
}
try {
 if (!$MemoryOnly) {
 $ready = $false
 for ($i=0; $i -lt 40; $i++) {
  if ($server.HasExited) { throw 'Local model service exited.' }
  try { $models=Invoke-RestMethod -Uri "http://$env:OLLAMA_HOST/api/tags" -TimeoutSec 2 -MaximumRedirection 0; $ready=$true; break }
  catch { Start-Sleep -Milliseconds 500 }
 }
 if (!$ready) { throw 'Local service failed to start.' }
 if ($models.models.name -notcontains 'qwen2.5:0.5b') {
  Write-Host 'Downloading the local model once. No personal prompts are included.'
  & $ollama pull qwen2.5:0.5b
  if ($LASTEXITCODE) { throw 'Model download failed.' }
 }
 if ($OpenJarvis) {
  $service = $null
  $previous = $env:OPENJARVIS_API_KEY
  try {
   $env:OPENJARVIS_API_KEY = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
   $service = Start-Process -FilePath $jarvis -ArgumentList 'serve --host 127.0.0.1 --port 8765 --engine ollama --model qwen2.5:0.5b --agent simple' -PassThru -NoNewWindow
   $env:AUREX_JARVIS_SESSION = $env:OPENJARVIS_API_KEY
   Remove-Item Env:OPENJARVIS_API_KEY
   $ready = $false
   for ($i=0; $i -lt 120; $i++) {
    if ($service.HasExited -or $server.HasExited) { throw 'Local service exited.' }
    try {
     Invoke-RestMethod -Uri 'http://127.0.0.1:8765/v1/models' -Headers @{Authorization="Bearer $env:AUREX_JARVIS_SESSION"} -TimeoutSec 2 -MaximumRedirection 0 | Out-Null
     $ready = $true
     break
    } catch { Start-Sleep -Milliseconds 500 }
   }
   if (!$ready) { throw 'OpenJarvis failed to start.' }
   & $node (Join-Path $PSScriptRoot 'openjarvis.mjs')
   if ($LASTEXITCODE) { throw 'OpenJarvis chat exited unexpectedly.' }
  } finally {
   Remove-Item Env:AUREX_JARVIS_SESSION -ErrorAction SilentlyContinue
   $env:OPENJARVIS_API_KEY = $previous
   if ($service -and !$service.HasExited) { & taskkill.exe /PID $service.Id /T /F | Out-Null }
  }
  return
 }
 }
 if (!(Test-Path $keyPath)) {
  if ((Test-Path (Join-Path $env:AUREX_PRIVATE_DIR 'memory.aes')) -or (Test-Path (Join-Path $env:AUREX_PRIVATE_DIR 'lessons.aes')) -or (Test-Path (Join-Path $env:AUREX_PRIVATE_DIR 'owner-face.aes'))) { throw 'Restore the original key first.' }
  $key=New-Object byte[] 32
  $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($key)
  $rng.Dispose()
  [IO.File]::WriteAllBytes($keyPath,[Security.Cryptography.ProtectedData]::Protect($key,$null,$scope))
 } else { $key=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($keyPath),$null,$scope) }
 $env:AUREX_PRIVATE_KEY=[Convert]::ToBase64String($key)
 [Array]::Clear($key,0,$key.Length)
 Remove-Item Env:AUREX_PAIR -ErrorAction SilentlyContinue
 if ($Bridge) {
  $pair = Read-Host 'One-hour AUREX companion token only (never the owner key)' -AsSecureString
  try {
   $env:AUREX_PAIR = ([System.Net.NetworkCredential]::new('', $pair)).Password.Trim()
   if ($env:AUREX_PAIR -cnotmatch '^[A-Za-z0-9_-]{43}$') { throw 'Invalid companion token format.' }
  } finally { $pair.Dispose() }
 }
 if ($MemoryOnly) { & $node (Join-Path $PSScriptRoot 'private.mjs') --memory-only }
 else { & $node (Join-Path $PSScriptRoot 'private.mjs') }
 if ($LASTEXITCODE) { throw 'AUREX Private exited unexpectedly.' }
} finally {
 Remove-Item Env:AUREX_PAIR -ErrorAction SilentlyContinue
 Remove-Item Env:AUREX_PRIVATE_KEY -ErrorAction SilentlyContinue
 if ($server -and !$server.HasExited) { $server.Kill() }
}
} finally { if ($sessionGuard) { $sessionGuard.Dispose() } }
