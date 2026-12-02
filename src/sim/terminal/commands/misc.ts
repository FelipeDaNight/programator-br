import { err, out, type CommandSpec } from './types';

export const echo: CommandSpec = {
  name: 'echo',
  summary: 'Mostra um texto na tela',
  usage: 'echo texto...',
  example: 'echo Olá, mundo',
  completes: 'none',
  run: ({ args }) => ({ lines: [out(args.join(' '))], exitCode: 0 }),
};

export const clear: CommandSpec = {
  name: 'clear',
  summary: 'Limpa a tela (atalho: Ctrl+L)',
  usage: 'clear',
  completes: 'none',
  run: () => ({ lines: [], exitCode: 0, clear: true }),
};

export const ajuda: CommandSpec = {
  name: 'ajuda',
  summary: 'Lista os comandos (ajuda <comando> mostra um exemplo)',
  usage: 'ajuda [comando]',
  example: 'ajuda mv',
  completes: 'commands',
  aliases: ['help'],
  run: ({ args, registry }) => {
    const specs = [...new Set(Object.values(registry))].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    const topic = args[0];
    if (topic) {
      const spec = specs.find((s) => s.name === topic || s.aliases?.includes(topic));
      if (!spec) {
        return {
          lines: [
            err(`ajuda: comando desconhecido: ${topic}`, 'command_not_found', { command: topic }),
          ],
          exitCode: 1,
        };
      }
      const lines = [
        {
          stream: 'stdout' as const,
          text: `${spec.name} — ${spec.summary}`,
          spans: [{ text: spec.name, style: 'accent' as const }, { text: ` — ${spec.summary}` }],
        },
        out(`  Uso:     ${spec.usage}`),
      ];
      if (spec.example) lines.push(out(`  Exemplo: ${spec.example}`));
      return { lines, exitCode: 0 };
    }
    const width = Math.max(...specs.map((s) => s.name.length));
    return {
      lines: [
        out('Comandos disponíveis:'),
        ...specs.map((s) => ({
          stream: 'stdout' as const,
          text: `  ${s.name.padEnd(width)}  ${s.summary}`,
          spans: [
            { text: `  ${s.name.padEnd(width)}`, style: 'accent' as const },
            { text: `  ${s.summary}` },
          ],
        })),
        {
          stream: 'stdout' as const,
          text: 'Dica: Tab completa nomes e ↑/↓ repetem comandos anteriores.',
          spans: [
            {
              text: 'Dica: Tab completa nomes e ↑/↓ repetem comandos anteriores.',
              style: 'muted' as const,
            },
          ],
        },
      ],
      exitCode: 0,
    };
  },
};
