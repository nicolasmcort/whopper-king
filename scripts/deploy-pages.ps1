# Build + deploy ambos fronts a Cloudflare Pages.
# Requiere .cloudflare-token en la raíz del repo.
$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot -Parent
Set-Location $project

$tokenFile = Join-Path $project '.cloudflare-token'
if (-not (Test-Path $tokenFile)) {
  throw 'Falta .cloudflare-token. Corre scripts/set-cloudflare-token.ps1'
}
$env:CLOUDFLARE_API_TOKEN = (Get-Content -Raw $tokenFile).Trim()

npm run build:both

npx --yes wrangler pages deploy dist-client --project-name=whopper-king --commit-dirty=true
npx --yes wrangler pages deploy dist-admin --project-name=whopper-king-admin --commit-dirty=true

Write-Host ''
Write-Host 'Cliente: https://whopper-king.pages.dev/'
Write-Host 'Admin:   https://whopper-king-admin.pages.dev/'
