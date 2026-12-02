# Guarda el API token de Cloudflare para el agente (User env + archivo local gitignored).
# Uso: .\scripts\set-cloudflare-token.ps1
# Pega el token cuando lo pida (no lo escribas en el chat).

$ErrorActionPreference = 'Stop'
$token = Read-Host -AsSecureString 'Pega el API Token de Cloudflare'
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($token)
try {
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
$plain = $plain.Trim().Trim("'").Trim('"')
if ($plain.Length -lt 20 -or $plain -eq 'PEGAR_AQUI') {
  throw 'Token inválido o placeholder. Copia el token real desde el dashboard.'
}

$root = Split-Path (Split-Path $PSScriptRoot -Parent) -ErrorAction SilentlyContinue
# script vive en sisinfo-local/scripts
$project = Split-Path $PSScriptRoot -Parent
$tokenFile = Join-Path $project '.cloudflare-token'
Set-Content -Path $tokenFile -Value $plain -Encoding ascii -NoNewline
[System.Environment]::SetEnvironmentVariable('CLOUDFLARE_API_TOKEN', $plain, 'User')
$env:CLOUDFLARE_API_TOKEN = $plain

Write-Host 'Token guardado en User env y .cloudflare-token'
npx --yes wrangler whoami
