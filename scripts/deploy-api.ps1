# Empaqueta api/ y redeploy en Lightsail (cert ephemeral Lightsail).
# Uso: .\scripts\deploy-api.ps1
$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot -Parent
$api = Join-Path $project 'api'
$region = 'us-east-2'
$instance = 'whopper-king-api'

python -c @"
import json, subprocess, pathlib, os, shutil, tarfile, tempfile
out = subprocess.check_output([
  'aws','lightsail','get-instance-access-details',
  '--instance-name','$instance','--region','$region',
  '--protocol','ssh','--output','json'
], text=True)
ad = json.loads(out)['accessDetails']
ssh_dir = pathlib.Path(os.environ['USERPROFILE']) / '.ssh'
key = ssh_dir / 'whopper-king-tmp'
cert = ssh_dir / 'whopper-king-tmp-cert.pub'
tmpk = ssh_dir / 'whopper-king-tmp.new'
tmpc = ssh_dir / 'whopper-king-tmp-cert.pub.new'
tmpk.write_bytes(ad['privateKey'].replace('\r','').encode('ascii'))
tmpc.write_bytes((ad['certKey'].replace('\r','') + '\n').encode('ascii'))
try:
    if key.exists(): key.unlink()
except Exception:
    pass
try:
    if cert.exists(): cert.unlink()
except Exception:
    pass
tmpk.replace(key)
tmpc.replace(cert)
api = pathlib.Path(r'$($api -replace '\\','\\')')
staging = pathlib.Path(tempfile.gettempdir()) / 'wk-api-staging'
if staging.exists():
    shutil.rmtree(staging, ignore_errors=True)
staging.mkdir(parents=True)
for name in ['app', 'migrations', 'requirements.txt']:
    src = api / name
    dst = staging / name
    if src.is_dir():
        shutil.copytree(src, dst, ignore=shutil.ignore_patterns('__pycache__', '*.pyc', '.venv', '.env'))
    else:
        shutil.copy2(src, dst)
tgz = pathlib.Path(tempfile.gettempdir()) / 'api.tgz'
if tgz.exists(): tgz.unlink()
with tarfile.open(tgz, 'w:gz') as tar:
    for p in staging.rglob('*'):
        if p.is_file():
            tar.add(p, arcname=str(p.relative_to(staging)).replace('\\\\','/'))
print(ad['ipAddress'])
print(str(tgz))
"@ | Tee-Object -Variable pyOut | Out-Null

$lines = @($pyOut | ForEach-Object { "$_" } | Where-Object { $_ })
$ip = $lines[0].Trim()
$tgz = $lines[1].Trim()
icacls "$env:USERPROFILE\.ssh\whopper-king-tmp" /inheritance:r /grant:r "$($env:USERNAME):(R)" | Out-Null
$sshArgs = @(
  '-o','StrictHostKeyChecking=accept-new',
  '-o','IdentitiesOnly=yes',
  '-i',"$env:USERPROFILE\.ssh\whopper-king-tmp",
  '-o',"CertificateFile=$env:USERPROFILE\.ssh\whopper-king-tmp-cert.pub"
)
scp @sshArgs $tgz "ubuntu@${ip}:/home/ubuntu/api.tgz"
# Remoto en LF: "set -o pipefail" con CRLF de Windows rompe bash ("invalid option name").
$remote = @'
set -euo pipefail
cd /home/ubuntu/whopper-api
sudo systemctl stop whopper-api || true
sudo rm -rf app migrations
sudo tar -xzf /home/ubuntu/api.tgz -C /home/ubuntu/whopper-api
sudo chown -R ubuntu:ubuntu /home/ubuntu/whopper-api
chmod -R u+rwX /home/ubuntu/whopper-api
. .venv/bin/activate
pip install -q -r requirements.txt
sudo systemctl daemon-reload
sudo systemctl start whopper-api
sleep 4
curl -sS http://127.0.0.1:8000/health
echo
systemctl is-active whopper-api
'@ -replace "`r`n", "`n"
$remotePath = Join-Path $env:TEMP 'wk-deploy-api-remote.sh'
[System.IO.File]::WriteAllText($remotePath, $remote + "`n")
scp @sshArgs $remotePath "ubuntu@${ip}:/tmp/wk-deploy-api.sh"
ssh @sshArgs "ubuntu@$ip" "bash /tmp/wk-deploy-api.sh"

Write-Host "API: https://3-145-177-172.sslip.io/health"
