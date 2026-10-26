import js from '@eslint/js'
import globals from 'globals'

// Lint focado em corretude (bugs reais), não em estilo — formatação segue o código existente.
export default [
  { ignores: ['node_modules/**', 'coverage/**'] },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      // `next` precisa existir na assinatura de error handlers do Express mesmo sem uso.
      'no-unused-vars': ['error', { argsIgnorePattern: '^_|^next$', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
    },
  },
]
