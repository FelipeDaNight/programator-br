import { describe, expect, it } from 'vitest';
import { basename, dirname, isInside, normalize, resolvePath, withTilde } from './path';

describe('path', () => {
  it('normaliza . e .. (sem passar da raiz)', () => {
    expect(normalize('/a/./b/../c//')).toBe('/a/c');
    expect(normalize('/../..')).toBe('/');
  });

  it('resolve relativo, absoluto e ~', () => {
    const home = '/home/ana';
    expect(resolvePath('/home/ana', 'logs', home)).toBe('/home/ana/logs');
    expect(resolvePath('/home/ana/logs', '..', home)).toBe('/home/ana');
    expect(resolvePath('/tmp', '/etc', home)).toBe('/etc');
    expect(resolvePath('/tmp', '~/docs', home)).toBe('/home/ana/docs');
    expect(resolvePath('/tmp', '~', home)).toBe('/home/ana');
  });

  it('dirname, basename, ~ no prompt e isInside', () => {
    expect(dirname('/a/b/c')).toBe('/a/b');
    expect(dirname('/a')).toBe('/');
    expect(basename('/a/b.txt')).toBe('b.txt');
    expect(withTilde('/home/ana/logs', '/home/ana')).toBe('~/logs');
    expect(withTilde('/home/anabel', '/home/ana')).toBe('/home/anabel');
    expect(isInside('/a/b', '/a')).toBe(true);
    expect(isInside('/ab', '/a')).toBe(false);
  });
});
