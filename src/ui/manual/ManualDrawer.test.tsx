// @vitest-environment jsdom
import { getBundledContent } from '@core/content/bundledContent';
import type { GameContent } from '@core/content/validateContent';
import { manualStore } from '@state/manualStore';
import { missionStore } from '@state/missionStore';
import { progressStore } from '@state/progressStore';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ManualDrawer } from './ManualDrawer';

afterEach(cleanup);

function content(): GameContent {
  const result = getBundledContent();
  if (!result.ok) throw new Error('conteúdo inválido');
  return result.content;
}

const concept = (id: string) => {
  const c = content().concepts.get(id);
  if (!c) throw new Error(id);
  return c;
};

beforeEach(() => {
  progressStore.getState().reset();
  missionStore.setState({ open: { workstation: null, rack: null }, attempts: {} });
  manualStore.setState({ isOpen: false, conceptId: null });
});

const drawer = () => screen.getByRole('complementary', { name: 'Manual do Técnico' });

describe('Manual do Técnico', () => {
  it('fechado não aparece', () => {
    render(<ManualDrawer content={content()} />);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('mostra só o que já foi visto; o resto fica como ??? com a missão que ensina', () => {
    progressStore.getState().completeMission(content(), 'term-01-demo', 0);
    act(() => {
      manualStore.getState().show();
    });
    render(<ManualDrawer content={content()} />);

    expect(screen.getByRole('button', { name: concept('sh.ls').title })).toBeDefined();
    expect(screen.queryByRole('button', { name: concept('net.ping').title })).toBeNull();
    expect(drawer().textContent).toContain('???');
    expect(drawer().textContent).toContain('Aprenda em:');
  });

  it('o que a missão aberta está ensinando já aparece', () => {
    progressStore.getState().completeMission(content(), 'py-01-demo', 0);
    act(() => {
      missionStore.getState().openMission(content(), 'py-02-guided');
      manualStore.getState().show();
    });
    render(<ManualDrawer content={content()} />);
    for (const id of content().missionsById.get('py-02-guided')?.teaches ?? []) {
      expect(screen.getByRole('button', { name: concept(id).title })).toBeDefined();
    }
  });

  it('página: resumo, exemplo e erros comuns; volta ao índice; Esc fecha', () => {
    progressStore.getState().completeMission(content(), 'term-01-demo', 0);
    act(() => {
      manualStore.getState().show();
    });
    render(<ManualDrawer content={content()} />);

    const mv = concept('sh.mv');
    fireEvent.click(screen.getByRole('button', { name: mv.title }));
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(mv.title);
    expect(drawer().textContent).toContain(mv.example.code);
    expect(drawer().textContent).toContain('Erros comuns');

    fireEvent.click(screen.getByRole('button', { name: '◀ Índice' }));
    expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('Manual do Técnico');

    fireEvent.keyDown(drawer(), { key: 'Escape' });
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('link direto para algo ainda não visto não mostra o conteúdo', () => {
    act(() => {
      manualStore.getState().show('net.gateway');
    });
    render(<ManualDrawer content={content()} />);
    expect(drawer().textContent).toContain('Você ainda não viu este assunto');
    expect(drawer().textContent).not.toContain(concept('net.gateway').example.code);
  });
});
