#Requires -Version 5.1
param([switch]$Bridge)
$ErrorActionPreference = 'Stop'
$node = (Get-Command node.exe -CommandType Application).Source
$ollama = (Get-Command ollama.exe -CommandType Application).Source
if ([int]((& $node --version).Trim().TrimStart('v').Split('.')[0]) -lt 22) { throw 'Install Node.js 22 or newer.' }
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_HOST = '127.0.0.1:11439'
$env:OLLAMA_NUM_PARALLEL = '1'
$env:OLLAMA_MAX_LOADED_MODELS = '1'
$env:AUREX_PRIVATE_DIR = Join-Path $env:LOCALAPPDATA 'AurexPrivate'
New-Item -Type Directory -Path $env:AUREX_PRIVATE_DIR -Force | Out-Null
$keyPath = Join-Path $env:AUREX_PRIVATE_DIR 'memory.key'
Add-Type -AssemblyName System.Security
$scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser
if (Get-NetTCPConnection -State Listen -LocalPort 11439 -ErrorAction SilentlyContinue) { throw 'Port 11439 is busy. Close the existing session first.' }
$server = Start-Process -FilePath $ollama -ArgumentList 'serve' -PassThru -WindowStyle Hidden
try {
 $ready = $false
 for ($i=0; $i -lt 40; $i++) {
  if ($server.HasExited) { throw 'Local model service exited.' }
  try { $models=Invoke-RestMethod -Uri 'http://127.0.0.1:11439/api/tags' -TimeoutSec 2 -MaximumRedirection 0; $ready=$true; break }
  catch { Start-Sleep -Milliseconds 500 }
 }
 if (!$ready) { throw 'Local service failed to start.' }
 if ($models.models.name -notcontains 'qwen2.5:0.5b') {
  Write-Host 'Downloading the local model once. No personal prompts are included.'
  & $ollama pull qwen2.5:0.5b
  if ($LASTEXITCODE) { throw 'Model download failed.' }
 }
 if (!(Test-Path $keyPath)) {
  if (Test-Path (Join-Path $env:AUREX_PRIVATE_DIR 'memory.aes')) { throw 'Restore the original key first.' }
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
 & $node (Join-Path $PSScriptRoot 'private.mjs')
} finally {
 Remove-Item Env:AUREX_PAIR -ErrorAction SilentlyContinue
 Remove-Item Env:AUREX_PRIVATE_KEY -ErrorAction SilentlyContinue
 if (!$server.HasExited) { $server.Kill() }
}
