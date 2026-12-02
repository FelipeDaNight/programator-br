// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BuildInfo } from './BuildInfo';

describe('BuildInfo', () => {
  it('mostra o nome do jogo em português', () => {
    render(<BuildInfo />);
    expect(screen.getByRole('status').textContent).toContain('Plantão de TI');
  });
});
