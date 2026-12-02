import base from './eslint.config.mjs';

// Pre-commit only: ESLint core formatting rules, auto-fixed on staged files.
// The source already satisfies all of them, so touching a file causes no churn.
export default [
  ...base,
  {
    files: ['**/*.ts'],
    rules: {
      'array-bracket-spacing': 'error',
      'arrow-spacing': 'error',
      'block-spacing': 'error',
      'comma-spacing': 'error',
      'comma-style': 'error',
      'eol-last': 'error',
      'func-call-spacing': 'error',
      'key-spacing': 'error',
      'keyword-spacing': 'error',
      'no-multi-spaces': 'error',
      'no-trailing-spaces': 'error',
      'no-whitespace-before-property': 'error',
      'object-curly-spacing': ['error', 'always'],
      'quotes': ['error', 'single', { avoidEscape: true }],
      'rest-spread-spacing': 'error',
      'semi': ['error', 'always'],
      'semi-spacing': 'error',
      'space-before-blocks': 'error',
      'space-in-parens': 'error',
      'space-infix-ops': 'error',
      'space-unary-ops': 'error',
      'template-curly-spacing': 'error',
    },
  },
];
