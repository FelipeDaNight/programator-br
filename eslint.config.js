// @ts-check
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import importX from 'eslint-plugin-import-x';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Regras de camada (ver docs/DESIGN.md):
 *   sim   → não importa nada do projeto
 *   core  → só sim
 *   state → core, sim
 *   game  → state, core, sim (nunca ui)
 *   ui    → state, core, sim (nunca game)
 *   App.tsx/main.tsx compõem game + ui.
 */
const layerZones = [
  {
    target: './src/sim',
    from: ['./src/core', './src/state', './src/game', './src/ui', './content'],
    message: 'A camada /sim é pura: não pode depender de nenhuma outra camada.',
  },
  {
    target: './src/core',
    from: ['./src/state', './src/game', './src/ui'],
    message: 'A camada /core só pode depender de /sim (e dos dados em /content).',
  },
  {
    target: './src/state',
    from: ['./src/game', './src/ui'],
    message: 'A camada /state não pode depender de /game nem de /ui.',
  },
  {
    target: './src/game',
    from: ['./src/ui'],
    message: '/game não importa /ui; a composição acontece em App.tsx.',
  },
  {
    target: './src/ui',
    from: ['./src/game'],
    message: '/ui não importa /game; a composição acontece em App.tsx.',
  },
];

const noFrameworkImports = {
  patterns: [
    {
      group: ['react', 'react-dom', 'react/*', 'three', 'three/*', '@react-three/*', 'zustand*'],
      message: 'sim/core são lógica pura: sem React, three.js ou Zustand.',
    },
  ],
};

export default defineConfig(
  { ignores: ['dist', 'coverage', 'public', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      ecmaVersion: 2023,
      globals: { ...globals.browser },
      parserOptions: {
        projectService: {
          allowDefaultProject: ['eslint.config.js'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { 'import-x': importX },
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({ project: './tsconfig.app.json' }),
      ],
    },
    rules: {
      'import-x/no-restricted-paths': ['error', { zones: layerZones }],
      'import-x/no-cycle': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['src/sim/**', 'src/core/**'],
    rules: { 'no-restricted-imports': ['error', noFrameworkImports] },
  },
  {
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    files: ['*.config.{js,ts}', 'scripts/**'],
    languageOptions: { globals: { ...globals.node } },
  },
);
