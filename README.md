# Plantão de TI

Jogo 3D educativo no navegador: você é o novo profissional de TI da empresa e resolve chamados
escrevendo Python, usando o terminal e configurando a rede de verdade.

Decisões de design e arquitetura: [`docs/DESIGN.md`](docs/DESIGN.md).

## Requisitos

- Node.js 22+

## Comandos

| Comando                | O que faz                                                                      |
| ---------------------- | ------------------------------------------------------------------------------ |
| `npm install`          | Instala as dependências                                                        |
| `npm run dev`          | Servidor de desenvolvimento (http://localhost:5173)                            |
| `npm test`             | Testes (Vitest)                                                                |
| `npm run lint`         | ESLint, incluindo as regras de camadas                                         |
| `npm run typecheck`    | Verificação de tipos                                                           |
| `npm run check`        | Tipos + lint + formatação + testes                                             |
| `npm run build`        | Build de produção em `dist/`                                                   |
| `npm run copy:pyodide` | Copia o Python (Pyodide) para `public/pyodide` (roda sozinho no `npm install`) |
