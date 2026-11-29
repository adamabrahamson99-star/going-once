import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['**/.expo/**', '**/dist/**', '**/generated/**', '.local-tools/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
];
