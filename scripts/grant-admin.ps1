# Asigna el grupo Cognito `administrador` a TODAS las identidades con ese email
# (email/password y Google federado).
# Uso: .\scripts\grant-admin.ps1 -Email dueña@ejemplo.com
param(
  [Parameter(Mandatory = $true)]
  [string]$Email
)

$PoolId = "us-east-2_HzXEJBF7U"
$Region = "us-east-2"
$Wanted = $Email.Trim().ToLowerInvariant()

$all = aws cognito-idp list-users `
  --user-pool-id $PoolId `
  --region $Region `
  --output json | ConvertFrom-Json

$matches = @()
foreach ($u in $all.Users) {
  $emailAttr = ($u.Attributes | Where-Object { $_.Name -eq 'email' }).Value
  if ($emailAttr -and $emailAttr.Trim().ToLowerInvariant() -eq $Wanted) {
    $matches += $u
  }
}

if ($matches.Count -eq 0) {
  Write-Host "Usuario no encontrado. Creando cuenta provisional Cognito (email/password)…"
  $TempPass = "WkTmp-" + ([guid]::NewGuid().ToString("N").Substring(0, 8)) + "Aa1!"
  aws cognito-idp admin-create-user `
    --user-pool-id $PoolId `
    --username $Wanted `
    --user-attributes Name=email,Value=$Wanted Name=email_verified,Value=true `
    --temporary-password $TempPass `
    --message-action SUPPRESS `
    --region $Region | Out-Null
  aws cognito-idp admin-set-user-password `
    --user-pool-id $PoolId `
    --username $Wanted `
    --password $TempPass `
    --permanent `
    --region $Region | Out-Null
  Write-Host "Cuenta creada. Contraseña temporal: $TempPass"
  $matches = @(
    [pscustomobject]@{ Username = $Wanted }
  )
}

foreach ($u in $matches) {
  $name = $u.Username
  Write-Host "Asignando admin a: $name"
  aws cognito-idp admin-add-user-to-group `
    --user-pool-id $PoolId `
    --username $name `
    --group-name administrador `
    --region $Region | Out-Null
  aws cognito-idp admin-add-user-to-group `
    --user-pool-id $PoolId `
    --username $name `
    --group-name cliente `
    --region $Region 2>$null | Out-Null
}

Write-Host "OK: $Wanted → administrador ($($matches.Count) identidad(es))"
Write-Host "Importante: cierra sesión y vuelve a entrar con Google para refrescar el JWT."
