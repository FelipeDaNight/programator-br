/**
 * Executores dos validadores de terminal. Olham o estado do sistema de
 * arquivos e o histórico interpretado do shell, nunca o texto digitado.
 */
import type { Validator } from '@core/content/schemas';
import {
  basename,
  dirname,
  getNode,
  listDir,
  matchAbsolute,
  walk,
  withTilde,
  type ShellState,
  type Vfs,
} from '@sim/terminal';
import { fail, interpolate, pass, type ValidatorResult } from './types';

export const TERMINAL_VALIDATOR_TYPES = [
  'fs_exists',
  'fs_not_exists',
  'fs_glob_count',
  'command_ran',
] as const;

export type TerminalValidator = Extract<
  Validator,
  { type: (typeof TERMINAL_VALIDATOR_TYPES)[number] }
>;
export type FsValidator = Exclude<TerminalValidator, { type: 'command_ran' }>;

export function isTerminalValidator(validator: Validator): validator is TerminalValidator {
  return (TERMINAL_VALIDATOR_TYPES as readonly string[]).includes(validator.type);
}

const kindWord = (type: 'file' | 'dir') => (type === 'dir' ? 'a pasta' : 'o arquivo');
const kindNoun = (type: 'file' | 'dir') => (type === 'dir' ? 'uma pasta' : 'um arquivo');

export function checkFs(v: FsValidator, vfs: Vfs, home: string): ValidatorResult {
  const tilde = (path: string) => withTilde(path, home);
  const custom = (params: Record<string, string | number>) =>
    v.message === undefined ? null : interpolate(v.message, params);

  switch (v.type) {
    case 'fs_exists': {
      const name = basename(v.path);
      const parent = dirname(v.path);
      const node = getNode(vfs, v.path);
      if (node?.type === v.nodeType) return pass(v.concept);
      if (node) {
        return fail(
          `“${name}” existe, mas é ${kindNoun(node.type)}; o pedido era ${kindNoun(v.nodeType)}.`,
          v.concept,
        );
      }
      // Quase acertou: maiúsculas/minúsculas.
      const sibling = (listDir(vfs, parent) ?? []).find(
        (n) => n.toLowerCase() === name.toLowerCase(),
      );
      if (sibling) {
        return fail(
          `Encontrei “${sibling}”, mas o nome pedido é “${name}”. O Linux diferencia maiúsculas de minúsculas.`,
          v.concept,
        );
      }
      // Quase acertou: lugar errado.
      const elsewhere = walk(vfs, home).find(
        (e) => e.node.type === v.nodeType && basename(e.path) === name,
      );
      if (elsewhere) {
        return fail(
          `${kindWord(v.nodeType) === 'a pasta' ? 'A pasta' : 'O arquivo'} “${name}” está em ${tilde(dirname(elsewhere.path))}, mas deveria estar em ${tilde(parent)}.`,
          v.concept,
        );
      }
      return fail(
        custom({ path: tilde(v.path) }) ??
          `Ainda não existe ${kindWord(v.nodeType)} “${name}” em ${tilde(parent)}.`,
        v.concept,
      );
    }
    case 'fs_not_exists': {
      if (!getNode(vfs, v.path)) return pass(v.concept);
      return fail(
        custom({ path: tilde(v.path) }) ??
          `“${basename(v.path)}” ainda existe em ${tilde(dirname(v.path))}.`,
        v.concept,
      );
    }
    case 'fs_glob_count': {
      const got = matchAbsolute(vfs, v.pattern).length;
      if (got === v.equals) return pass(v.concept);
      const params = { got, expected: v.equals, pattern: tilde(v.pattern) };
      return fail(
        custom(params) ??
          interpolate('Encontrei {got} itens em {pattern}; o esperado era {expected}.', params),
        v.concept,
      );
    }
  }
}

export function checkCommandRan(
  v: Extract<TerminalValidator, { type: 'command_ran' }>,
  /** Os demais validadores, avaliados no estado logo depois de cada execução. */
  othersPass: (snapshot: ShellState) => boolean,
  state: ShellState,
): ValidatorResult {
  const shown = v.target ? `${v.command} ${withTilde(v.target, state.home)}` : v.command;
  const runs = state.history.filter(
    (h) =>
      h.exitCode === 0 &&
      h.command === v.command &&
      (v.target === undefined || h.targets.includes(v.target)),
  );
  const ok = v.afterOthers
    ? runs.some((h) =>
        othersPass({ ...state, vfs: h.vfsAfter, cwd: h.cwdAfter, network: h.networkAfter }),
      )
    : runs.length > 0;
  if (ok) return pass(v.concept);
  if (runs.length > 0) {
    return fail(
      `Você rodou \`${shown}\` antes de terminar o resto. Rode de novo para conferir o resultado final.`,
      v.concept,
    );
  }
  return fail(
    v.message === undefined
      ? `Falta rodar \`${shown}\` para conferir.`
      : interpolate(v.message, { command: shown }),
    v.concept,
  );
}
