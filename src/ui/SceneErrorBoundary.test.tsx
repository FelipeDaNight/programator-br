// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SceneErrorBoundary } from './SceneErrorBoundary';

afterEach(cleanup);

function Broken(): never {
  throw new Error('Error creating WebGL context.');
}

describe('SceneErrorBoundary', () => {
  it('sem erro, mostra a cena', () => {
    render(
      <SceneErrorBoundary>
        <p>cena</p>
      </SceneErrorBoundary>,
    );
    expect(screen.getByText('cena')).toBeDefined();
  });

  it('se a cena quebra, explica o que fazer em português', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <SceneErrorBoundary>
        <Broken />
      </SceneErrorBoundary>,
    );
    const alert = screen.getByRole('alert').textContent;
    expect(alert).toContain('Não foi possível abrir o escritório em 3D');
    expect(alert).toContain('aceleração de hardware');
    expect(alert).toContain('Error creating WebGL context.');
    vi.restoreAllMocks();
  });
});
