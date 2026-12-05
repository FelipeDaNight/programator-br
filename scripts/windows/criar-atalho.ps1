# Cria o atalho "Plantão de TI" na Área de Trabalho. Rode uma vez:
#   powershell -ExecutionPolicy Bypass -File scripts\windows\criar-atalho.ps1
# (ou: npm run atalho). Se mover a pasta do projeto, rode de novo.

$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$iniciar = Join-Path $PSScriptRoot 'iniciar.ps1'
$icone = Join-Path $PSScriptRoot 'plantao.ico'

# GetFolderPath acha a Área de Trabalho mesmo quando o OneDrive a moveu.
$areaDeTrabalho = [Environment]::GetFolderPath('Desktop')
$caminho = Join-Path $areaDeTrabalho 'Plantão de TI.lnk'

$shell = New-Object -ComObject WScript.Shell
$atalho = $shell.CreateShortcut($caminho)
$atalho.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$atalho.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$iniciar`""
$atalho.WorkingDirectory = $raiz
$atalho.IconLocation = "$icone,0"
$atalho.WindowStyle = 7 # janela do servidor minimizada
$atalho.Description = 'Abre o Plantão de TI no navegador'
$atalho.Save()

Write-Host "Atalho criado: $caminho"
Write-Host 'Dê dois cliques nele para abrir o jogo.'
