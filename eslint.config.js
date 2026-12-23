import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const forbid = (...patterns) => ({
  '@typescript-eslint/no-restricted-imports': ['error', { patterns }],
});
const serverCode = {
  group: ['@gurihel/server', '@gurihel/server/*', '**/server/src/**', 'mongoose', 'mongodb'],
  message: 'The client uses contracts from @gurihel/shared, never server code.',
};

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', '.local/**', 'docs/reference/**'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
    },
  },
  {
    // Mongoose types plain schema options and filters as class instances, but its API takes literals.
    files: ['server/src/{modules,jobs,middleware,scripts}/**/*.ts', 'server/test/**/*.ts'],
    rules: { '@typescript-eslint/no-unsafe-class-instance-assignment': 'off' },
  },
  {
    files: ['**/*.test.ts', 'server/test/**/*.ts'],
    rules: {
      // supertest types a response body as any; tests parse it with the shared schemas.
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
    },
  },
  {
    files: ['client/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, jsxA11y.flatConfigs.strict],
    languageOptions: { globals: globals.browser },
    rules: forbid(serverCode),
  },
  {
    files: ['client/src/ui/**/*.{ts,tsx}'],
    rules: forbid(serverCode, {
      group: ['**/features/**', '@gurihel/shared'],
      message: 'ui/ holds visual primitives and knows nothing about the domain.',
    }),
  },
  {
    files: ['shared/src/**/*.ts'],
    rules: forbid(serverCode, {
      group: ['**/client/**', 'react'],
      message: 'shared/ stays neutral.',
    }),
  },
  { files: ['**/*.{js,mjs}'], languageOptions: { globals: globals.node } },
);
