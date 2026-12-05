# Abre o Plantão de TI: sobe o servidor do jogo (se ainda não estiver rodando)
# e abre o navegador. É o que o atalho da Área de Trabalho executa.
# Feche esta janela para encerrar o servidor.

$ErrorActionPreference = 'Stop'
$Host.UI.RawUI.WindowTitle = 'Plantão de TI (feche esta janela para encerrar o jogo)'
$porta = 5173
$endereco = "http://localhost:$porta"
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Set-Location $raiz

function Avisar([string] $texto) {
  Add-Type -AssemblyName PresentationFramework
  [void][System.Windows.MessageBox]::Show($texto, 'Plantão de TI')
}

# Já está rodando (atalho clicado de novo)? Só abre o navegador.
$rodando = Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue
if ($rodando) {
  Start-Process $endereco
  exit 0
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Avisar 'Não encontrei o Node.js. Instale o Node 22 ou mais novo (nodejs.org) e clique no atalho de novo.'
  exit 1
}

if (-not (Test-Path (Join-Path $raiz 'node_modules'))) {
  Write-Host 'Primeira vez: instalando as dependências (pode levar alguns minutos)...'
  & npm.cmd install
  if ($LASTEXITCODE -ne 0) {
    Avisar 'A instalação das dependências (npm install) falhou. Veja o erro na janela do jogo.'
    Read-Host 'Aperte Enter para fechar'
    exit 1
  }
}

Write-Host "Plantão de TI rodando em $endereco"
Write-Host 'O navegador abre sozinho. Feche esta janela para encerrar o jogo.'
& npm.cmd run jogar
if ($LASTEXITCODE -ne 0) {
  Avisar 'O servidor do jogo parou com erro. Veja a mensagem na janela do jogo.'
  Read-Host 'Aperte Enter para fechar'
}
