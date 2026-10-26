import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'

// Lint focado em corretude (bugs reais), não em estilo — formatação segue o código existente.
export default [
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**'] },
  js.configs.recommended,
  ...pluginVue.configs['flat/essential'],
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      // O projeto usa nomes de componente de uma palavra (Navbar, Carousel) por convenção.
      'vue/multi-word-component-names': 'off',
    },
  },
  {
    files: ['*.config.js', '**/*.test.js'],
    languageOptions: { globals: { ...globals.node } },
  },
]
