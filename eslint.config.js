import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    rules: {
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: 'error',
    },
  },
  {
    // Extension code runs in the browser, where `document` and `chrome` exist.
    files: ['extension/**/*.js'],
    languageOptions: { globals: { ...globals.browser, ...globals.webextensions } },
  },
  {
    // Tests run in Node.
    files: ['tests/**/*.js'],
    languageOptions: { globals: globals.node },
  },
];
