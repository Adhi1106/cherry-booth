import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['.scratch/', 'dist/', 'node_modules/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2024, sourceType: 'module' },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'prefer-const': 'error',
      eqeqeq: 'error',
      'no-var': 'error',
    },
  },
  { files: ['src/**'], languageOptions: { globals: globals.browser } },
  { files: ['build/sw-template.js'], languageOptions: { globals: globals.serviceworker } },
  { files: ['api/**', 'scripts/**', 'tests/**', '*.config.js'], languageOptions: { globals: globals.node } },
  { files: ['tests/e2e/**'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
