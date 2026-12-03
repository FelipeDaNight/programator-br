// @vitest-environment jsdom
/**
 * Fase 1 inteira jogada pela interface: as 9 missões em ordem, com os
 * gabaritos do conteúdo digitados no terminal ou no editor. Confere desbloqueio,
 * XP, a promoção a Júnior (com a mensagem da Rita) e a liberação do rack.
 * O Monaco vira um <textarea> e o Python roda no Pyodide do Node.
 */
import { getBundledContent } from '@core/content/bundledContent';
import type { Mission } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { rankForXp, totalXp } from '@core/progression';
import type { PythonEngine } from '@sim/python/engine';
import { loadTestEngine } from '@sim/python/testEngine';
import { missionStore } from '@state/missionStore';
import { progressStore } from '@state/progressStore';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MissionView } from './MissionView';

const python = vi.hoisted(() => ({ engine: null as PythonEngine | null }));

vi.mock('@state/pythonRunner', () => ({
  getPythonRunner: () => ({
    status: () => 'ready',
    subscribe: () => () => undefined,
    request: (request: Parameters<PythonEngine['handle']>[0]) => {
      if (!python.engine) throw new Error('Python não carregou');
      return Promise.resolve({ kind: 'done', response: python.engine.handle(request) });
    },
    dispose: () => undefined,
  }),
}));

vi.mock('../audio/sounds', () => ({ playSound: vi.fn() }));

vi.mock('../code/CodeEditor', () => ({
  default: ({
    value,
    onChange,
    readOnly,
  }: {
    value: string;
    onChange: (v: string) => void;
    readOnly?: boolean;
  }) => (
    <textarea
      aria-label="Código"
      value={value}
      readOnly={readOnly}
      onChange={(e) => {
        onChange(e.target.value);
      }}
    />
  ),
}));

const result = getBundledContent();
if (!result.ok) throw new Error('conteúdo inválido');
const content: GameContent = result.content;

/** Ordem em que um jogador faz a Fase 1. */
const PHASE_ONE = [
  'term-01-demo',
  'term-02-guided',
  'term-03-challenge',
  'py-01-demo',
  'py-02-guided',
  'py-03-challenge',
  'net-01-demo',
  'net-02-guided',
  'net-03-challenge',
];

beforeAll(async () => {
  python.engine = await loadTestEngine();
  progressStore.getState().reset();
  missionStore.setState({ open: { workstation: null, rack: null }, attempts: {} });
}, 60_000);

afterAll(() => {
  progressStore.getState().reset();
});

const mission = (id: string): Mission => {
  const m = content.missionsById.get(id);
  if (!m) throw new Error(id);
  return m;
};

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const panel = () => screen.getByRole('complementary', { name: 'Chamado' }).textContent;

function typeCommand(command: string) {
  const input = screen.getByLabelText<HTMLInputElement>('Linha de comando');
  fireEvent.change(input, { target: { value: command } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

async function writeCode(code: string) {
  const editor = await screen.findByLabelText<HTMLTextAreaElement>('Código');
  fireEvent.change(editor, { target: { value: code } });
}

async function playDemo(m: Extract<Mission, { stage: 'demo' }>) {
  fireEvent.click(button('Começar'));
  for (let i = 1; i < m.script.length; i++) {
    // O Python da demonstração roda assíncrono: espera o "Próximo" voltar.
    await waitFor(() => {
      expect(button(/Próximo/).hasAttribute('disabled')).toBe(false);
    });
    fireEvent.click(button(/Próximo/));
  }
  fireEvent.click(await screen.findByRole('button', { name: /Concluir/ }));
}

async function play(m: Mission) {
  if (m.stage === 'demo') return playDemo(m);
  const solution = m.solution;
  if (!solution) throw new Error(`${m.id} sem gabarito`);

  if ('commands' in solution) {
    for (const command of solution.commands) typeCommand(command);
    if (m.stage === 'challenge') fireEvent.click(button('Entregar chamado'));
    return;
  }
  await writeCode(solution.code);
  fireEvent.click(button(m.stage === 'guided' ? /Executar/ : 'Entregar chamado'));
}

describe('Fase 1 jogada pela interface', () => {
  it('as 9 missões, em ordem, do Estagiário ao Júnior', async () => {
    let promoted = false;

    for (const id of PHASE_ONE) {
      const m = mission(id);
      const xpBefore = totalXp(progressStore.getState().progress);

      act(() => {
        expect(missionStore.getState().openMission(content, id), id).toEqual({
          ok: true,
          station: m.station,
        });
      });
      render(<MissionView station={m.station} content={content} active />);

      await play(m);
      const done = m.stage === 'demo' ? 'Demonstração concluída!' : 'Chamado resolvido!';
      await waitFor(() => {
        expect(panel(), id).toContain(done);
      });

      const xp = totalXp(progressStore.getState().progress);
      expect(xp, id).toBeGreaterThan(xpBefore);
      expect(panel()).toContain(`+${xp - xpBefore} XP`);

      const junior = content.ranks.find((r) => r.id === 'junior');
      if (!promoted && rankForXp(xp, content.ranks).id === 'junior') {
        promoted = true;
        expect(panel()).toContain('Você foi promovido a Júnior');
        expect(panel()).toContain(junior?.promotion ?? '???');
        // A rede só abre depois da promoção.
        expect(id.startsWith('net-')).toBe(false);
      }

      fireEvent.click(button('Fechar chamado'));
      expect(missionStore.getState().open[m.station]).toBeNull();
      cleanup();

      // Antes da promoção, o rack continua trancado.
      if (!promoted) {
        expect(missionStore.getState().openMission(content, 'net-01-demo').ok).toBe(false);
      }
    }

    expect(promoted).toBe(true);
    expect(Object.keys(progressStore.getState().progress.completed)).toEqual(
      expect.arrayContaining(PHASE_ONE),
    );
  }, 60_000);
});
