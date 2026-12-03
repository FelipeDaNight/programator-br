// @vitest-environment jsdom
import { getBundledContent } from '@core/content/bundledContent';
import type { GameContent } from '@core/content/validateContent';
import { manualStore } from '@state/manualStore';
import { missionStore } from '@state/missionStore';
import { progressStore } from '@state/progressStore';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playSound } from '../audio/sounds';
import { MissionView } from './MissionView';

vi.mock('../audio/sounds', () => ({ playSound: vi.fn() }));

afterEach(cleanup);

function content(): GameContent {
  const result = getBundledContent();
  if (!result.ok) throw new Error('conteúdo inválido');
  return result.content;
}

beforeEach(() => {
  vi.mocked(playSound).mockClear();
  progressStore.getState().reset();
  missionStore.setState({ open: { workstation: null, rack: null }, attempts: {} });
});

function complete(...ids: string[]) {
  for (const id of ids) progressStore.getState().completeMission(content(), id, 0);
}

function openMission(id: string) {
  act(() => {
    expect(missionStore.getState().openMission(content(), id).ok).toBe(true);
  });
  render(<MissionView station="workstation" content={content()} active />);
}

const click = (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }));
};

function typeCommand(command: string) {
  const input = screen.getByLabelText<HTMLInputElement>('Linha de comando');
  fireEvent.change(input, { target: { value: command } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

const panel = () => screen.getByRole('complementary', { name: 'Chamado' }).textContent;

describe('demonstração', () => {
  it('a Rita roda cada comando no terminal; no fim, concluir dá o XP da demo', () => {
    openMission('term-01-demo');
    const input = screen.getByLabelText<HTMLInputElement>('Linha de comando');
    expect(input.readOnly).toBe(true);

    click('Começar');
    expect(panel()).toContain('Oi! Eu sou a Rita');
    expect(screen.getByRole('log').textContent).toContain('ajuda');

    const steps = content().missionsById.get('term-01-demo');
    if (steps?.stage !== 'demo') throw new Error('esperava demo');
    for (let i = 1; i < steps.script.length; i++) click(/Próximo/);
    expect(screen.getByRole('log').textContent).toContain('mv *.bak backups/');

    click(/Concluir/);
    expect(panel()).toContain('+10 XP');
    expect(playSound).toHaveBeenCalledWith('success');
    expect(progressStore.getState().progress.completed['term-01-demo']).toBeDefined();

    click('Fechar chamado');
    expect(missionStore.getState().open.workstation).toBeNull();
  });
});

describe('demonstração: voltar um passo', () => {
  it('refaz do início até o passo anterior; avançar de novo repete igual', () => {
    openMission('term-01-demo');
    click('Começar');
    for (let i = 1; i < 5; i++) click(/Próximo/); // passo 5: mv *.bak backups/
    const log = () => screen.getByRole('log').textContent;
    expect(log()).toContain('mv *.bak backups/');

    click(/Voltar/);
    expect(panel()).toContain('4 de 8');
    expect(log()).toContain('mkdir backups');
    expect(log()).not.toContain('mv *.bak');

    click(/Próximo/);
    expect(log().match(/mv \*\.bak/g)).toHaveLength(1);
    expect(log()).not.toContain('No such file');
  });
});

describe('prática guiada', () => {
  beforeEach(() => {
    complete('term-01-demo');
  });

  it('um passo por vez, conferido a cada comando', () => {
    openMission('term-02-guided');
    expect(panel()).toContain('Passo 1 de 3');

    typeCommand('ls'); // explorar não é errar
    expect(screen.queryByRole('alert')).toBeNull();
    expect(playSound).not.toHaveBeenCalled();

    typeCommand('mkdir logs');
    expect(panel()).toContain('Passo 2 de 3');
  });

  it('erro comum aparece na hora e a ajuda da Rita surge depois de erros repetidos', () => {
    openMission('term-02-guided');
    typeCommand('mkdir logs');
    typeCommand('mv notas.txt logs/');
    expect(screen.getByRole('alert').textContent).toContain('não é um log');
    expect(panel()).not.toContain('Quer uma dica?');
    expect(playSound).toHaveBeenCalledWith('error');
    click(/Ver no manual/);
    expect(manualStore.getState()).toMatchObject({ isOpen: true, conceptId: 'sh.glob' });

    typeCommand('mv arquivo-que-nao-existe logs/');
    expect(panel()).toContain('Quer uma dica?');
    click('Ver dica');
    expect(panel()).toContain('mv *.log logs/');
    expect(panel()).not.toContain('Quer uma dica?');
  });

  it('dica diminui o bônus; ao terminar, o XP sai com o bônus que sobrou', () => {
    openMission('term-02-guided');
    expect(panel()).toContain('bônus de 12 XP');
    click('Ver dica deste passo');
    expect(panel()).toContain('bônus de 8 XP');

    typeCommand('mkdir logs');
    typeCommand('mv *.log logs/');
    typeCommand('ls logs');
    expect(panel()).toContain('Chamado resolvido!');
    expect(panel()).toContain('+48 XP');
    expect(screen.getByLabelText<HTMLInputElement>('Linha de comando').readOnly).toBe(true);
  });

  it('Recomeçar volta ao estado inicial', () => {
    openMission('term-02-guided');
    typeCommand('mkdir logs');
    act(() => {
      missionStore.getState().restartMission('term-02-guided');
    });
    expect(panel()).toContain('Passo 1 de 3');
    typeCommand('ls');
    expect(screen.getByRole('log').textContent).not.toMatch(/logs\s/);
  });
});

describe('chamado', () => {
  beforeEach(() => {
    complete('term-01-demo', 'term-02-guided');
  });

  it('só confere ao entregar; os motivos não dão a resposta; depois resolve', () => {
    openMission('term-03-challenge');
    typeCommand('cd compartilhado/financeiro');
    typeCommand('mkdir relatorios');
    expect(screen.queryByRole('alert')).toBeNull();

    click('Entregar chamado');
    expect(screen.getByRole('alert').textContent).toContain('planilhas');
    expect(panel()).not.toContain('Chamado resolvido!');

    typeCommand('mv *.csv relatorios/');
    typeCommand('ls relatorios');
    click('Entregar chamado');
    expect(panel()).toContain('Chamado resolvido!');
  });

  it('dicas abrem em ordem e custam bônus', () => {
    openMission('term-03-challenge');
    click('Pedir dica (3)');
    click('Pedir dica (2)');
    expect(screen.getAllByText(/💡/)).toHaveLength(2);
    expect(panel()).toContain('Pedir dica (1)');
  });
});
