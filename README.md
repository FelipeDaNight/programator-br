# Plantão de TI

Jogo 3D educativo no navegador: você é o novo profissional de TI da empresa e resolve chamados
escrevendo Python, usando o terminal e configurando a rede de verdade.

Decisões de design e arquitetura: [`docs/DESIGN.md`](docs/DESIGN.md).

## Requisitos

- Node.js 22+
- Navegador com WebGL (Chrome, Edge ou Firefox atualizados, com aceleração de hardware ligada)

No Windows, se o `npm run check` reclamar de formatação logo depois de clonar, os arquivos
vieram com fim de linha CRLF. O `.gitattributes` evita isso em clones novos; num clone antigo,
rode uma vez (descarta mudanças não salvas):

```bash
git rm --cached -r . -q && git reset --hard
```

## Abrir com dois cliques (Windows)

Rode uma vez, na pasta do projeto, para criar o atalho **Plantão de TI** na Área de Trabalho:

```bash
npm run atalho
```

O atalho sobe o servidor do jogo numa janela minimizada e abre o navegador. Para encerrar,
feche essa janela. Clicar de novo com o jogo já aberto só abre o navegador. Se mover a pasta do
projeto, rode `npm run atalho` de novo.

## Comandos

| Comando                | O que faz                                                                      |
| ---------------------- | ------------------------------------------------------------------------------ |
| `npm install`          | Instala as dependências                                                        |
| `npm run dev`          | Servidor de desenvolvimento (http://localhost:5173)                            |
| `npm run jogar`        | Igual ao `dev`, já abrindo o navegador (é o que o atalho usa)                  |
| `npm run atalho`       | Cria o atalho na Área de Trabalho (Windows)                                    |
| `npm test`             | Testes (Vitest)                                                                |
| `npm run lint`         | ESLint, incluindo as regras de camadas                                         |
| `npm run typecheck`    | Verificação de tipos                                                           |
| `npm run check`        | Tipos + lint + formatação + testes                                             |
| `npm run build`        | Build de produção em `dist/`                                                   |
| `npm run copy:pyodide` | Copia o Python (Pyodide) para `public/pyodide` (roda sozinho no `npm install`) |
