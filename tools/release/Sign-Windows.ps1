param(
 [Parameter(Mandatory)][string]$Installer,
 [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$ExpectedHash,
 [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{40}$')][string]$Thumbprint,
 [Parameter(Mandatory)][string]$Destination
)
$ErrorActionPreference='Stop'
if ([IO.Path]::GetExtension($Destination) -ne '.exe' -or (Test-Path -LiteralPath $Destination)) { throw 'Choose an unused exe destination' }
if ((Get-FileHash -LiteralPath $Installer -Algorithm SHA256).Hash -ne $ExpectedHash) { throw 'Unexpected installer hash' }
$cert=Get-Item -LiteralPath "Cert:\CurrentUser\My\$Thumbprint"
if (!$cert.HasPrivateKey -or $cert.NotAfter -lt (Get-Date) -or $cert.NotBefore -gt (Get-Date)) { throw 'Signing identity unavailable' }
$path=Join-Path ([IO.Path]::GetTempPath()) ("aurex-"+[guid]::NewGuid()+".exe")
try {
 [IO.File]::Copy((Resolve-Path -LiteralPath $Installer).Path,$path,$false)
 if ((Get-FileHash -LiteralPath $path).Hash -ne $ExpectedHash) { throw 'Input changed' }
 $null=Set-AuthenticodeSignature -LiteralPath $path -Certificate $cert -HashAlgorithm SHA256
 $check=Get-AuthenticodeSignature -LiteralPath $path
 if ($check.Status -ne 'Valid' -or $check.SignerCertificate.Thumbprint -ne $Thumbprint) { throw 'Untrusted or mismatched signature' }
 [IO.File]::Copy($path,$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination),$false)
 Get-FileHash -LiteralPath $Destination
} finally {
 if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
}
