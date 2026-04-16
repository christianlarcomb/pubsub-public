export default [
  {
    ignores: [
      'config/**',
      '**/archived/**',
      'node_modules/**',
      'node_modules_runtime/**',
      'dist/**',
      'build/**',
      'coverage/**',
      '**/.*'
    ]
  },
  {
    files: ['**/*.js', '**/*.ts', '**/*.cjs', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module'
    },
    rules: {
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
      camelcase: 'off'
    }
  }
];
