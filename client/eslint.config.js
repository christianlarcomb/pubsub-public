import react from 'eslint-plugin-react';

export default [
  {
    ignores: [
      'config/**',
      '**/archived/**',
      'node_modules/**',
      'dist/**',
      'build/**',
      'coverage/**',
      '**/.*'
    ]
  },
  {
    files: ['**/*.js', '**/*.jsx'],
    plugins: {
      react
    },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: {
          jsx: true
        }
      }
    },
    rules: {
      ...react.configs.recommended.rules,
      indent: ['warn', 2],
      'key-spacing': 'off',
      'no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_'
        }
      ],
      camelcase: 'off',
      'react/no-unescaped-entities': 'off'
    },
    settings: {
      react: {
        version: 'detect'
      }
    }
  }
];
