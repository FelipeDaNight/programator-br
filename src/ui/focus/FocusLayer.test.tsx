// @vitest-environment jsdom
import { getBundledContent } from '@core/content/bundledContent';
import type { GameContent } from '@core/content/validateContent';
import { gameStore } from '@state/gameStore';
import { missionStore } from '@state/missionStore';
import { progressStore } from '@state/progressStore';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FocusLayer } from './FocusLayer';

afterEach(cleanup);

function content(): GameContent {
  const result = getBundledContent();
  if (!result.ok) throw new Error('conteúdo inválido');
  return result.content;
}

const focusOn = (station: 'workstation' | 'rack') => {
  const targetId = station === 'workstation' ? 'workstation-main' : 'rack-main';
  act(() => {
    const { dispatch } = gameStore.getState();
    dispatch({ type: 'POINTER_LOCKED' });
    dispatch({ type: 'FOCUS', focus: { targetId, station } });
    dispatch({ type: 'CAMERA_ARRIVED', pointerLocked: false });
  });
};

const exitWithShortcut = () => {
  act(() => {
    fireEvent.keyDown(window, { code: 'KeyQ', key: 'q', altKey: true });
  });
};

const returnToWorld = () => {
  act(() => {
    gameStore.getState().dispatch({ type: 'CAMERA_ARRIVED', pointerLocked: true });
  });
};

/** O título está na tela e visível? (Telas já abertas ficam montadas, escondidas.) */
const visible = (title: string) => {
  const element = screen.queryByText(title);
  return element !== null && element.closest('[hidden]') === null;
};

beforeEach(() => {
  gameStore.setState({ mode: { kind: 'exploring' } });
  missionStore.setState({ open: { workstation: null, rack: null }, attempts: {} });
  progressStore.getState().reset();
});

describe('FocusLayer', () => {
  it('só aparece com a câmera parada na tela; Alt+Q sai', () => {
    render(<FocusLayer content={content()} />);
    expect(visible('Seu computador')).toBe(false);

    focusOn('workstation');
    expect(visible('Seu computador')).toBe(true);
    expect(screen.getByRole('button', { name: /Sair/ }).textContent).toContain('Alt+Q');

    exitWithShortcut();
    expect(gameStore.getState().mode.kind).toBe('exiting_focus');
    expect(visible('Seu computador')).toBe(false);
    expect(screen.queryByText('Seu computador')).not.toBeNull(); // continua montada
  });

  it('Alt+Q fora do foco não faz nada', () => {
    render(<FocusLayer content={content()} />);
    exitWithShortcut();
    expect(gameStore.getState().mode.kind).toBe('exploring');
  });

  it('Chamados: mostra o cargo e explica por que um chamado está bloqueado', () => {
    render(<FocusLayer content={content()} />);
    focusOn('workstation');
    const list = screen.getByRole('button', { name: /Rita configura um PC novo/ });
    expect(list.textContent).toContain('Bloqueado');
    fireEvent.click(list);
    expect(screen.getByText(/Requer o cargo/)).toBeTruthy();
    expect(screen.getAllByText(/Conclua antes/).length).toBeGreaterThan(0);
  });

  it('o terminal livre continua como estava ao sair e voltar', () => {
    render(<FocusLayer content={content()} />);
    focusOn('workstation');
    fireEvent.click(screen.getByRole('button', { name: /Terminal/ }));
    const input = screen.getByLabelText<HTMLInputElement>('Linha de comando');
    fireEvent.change(input, { target: { value: 'mkdir backup' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    exitWithShortcut();
    returnToWorld();
    focusOn('workstation');

    const again = screen.getByLabelText<HTMLInputElement>('Linha de comando');
    fireEvent.change(again, { target: { value: 'ls' } });
    fireEvent.keyDown(again, { key: 'Enter' });
    expect(within(screen.getAllByRole('log')[0] as HTMLElement).getAllByText(/backup/).length).toBe(
      2,
    );
  });

  it('o rack abre o console da rede com a lista de equipamentos', () => {
    render(<FocusLayer content={content()} />);
    focusOn('rack');
    expect(screen.getByText('Rack de rede')).toBeTruthy();
    expect(screen.getByText('PC da bancada')).toBeTruthy();
    expect(screen.getByText('Roteador')).toBeTruthy();
  });

  it('abrir um chamado na lista leva direto a ele; um chamado por mesa', () => {
    render(<FocusLayer content={content()} />);
    focusOn('workstation');
    fireEvent.click(screen.getByRole('button', { name: /Rita organiza os backups/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir chamado' }));
    expect(screen.getByRole('button', { name: 'Começar' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /Chamado aberto/ }).getAttribute('aria-current'),
    ).toBe('page');

    // Outro chamado da mesma mesa espera este terminar.
    fireEvent.click(screen.getByRole('button', { name: /Chamados/ }));
    fireEvent.click(screen.getByRole('button', { name: /Rita calcula a temperatura/ }));
    expect(screen.getByText(/Você já está atendendo/)).toBeTruthy();
  });
});
