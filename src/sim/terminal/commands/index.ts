import { cat, cd, cp, ls, mkdir, mv, pwd, rm, touch } from './files';
import { ajuda, clear, echo } from './misc';
import type { CommandRegistry, CommandSpec } from './types';

export function createRegistry(...specs: CommandSpec[]): CommandRegistry {
  const registry: Record<string, CommandSpec> = {};
  for (const spec of specs) {
    registry[spec.name] = spec;
    for (const alias of spec.aliases ?? []) registry[alias] = spec;
  }
  return registry;
}

/** Comandos básicos de arquivos. A trilha de rede acrescenta `ip` e `ping`. */
export const basicCommands: readonly CommandSpec[] = [
  ajuda,
  pwd,
  ls,
  cd,
  mkdir,
  mv,
  cp,
  rm,
  cat,
  touch,
  echo,
  clear,
];

export const defaultRegistry = createRegistry(...basicCommands);

export type { CommandRegistry, CommandSpec } from './types';
