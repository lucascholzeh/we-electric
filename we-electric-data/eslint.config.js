import js from '@eslint/js';
import globals from 'globals';

// Lint focado em corretude (bugs reais), não em estilo — formatação segue o código existente.
export default [
  { ignores: ['node_modules/**', 'coverage/**', 'reports/**'] },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
    },
  },
];
