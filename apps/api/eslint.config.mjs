import base from '@audit/config/eslint';

export default [
  ...base,
  {
    files: ['test/env.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        process: 'readonly',
        Buffer: 'readonly',
        require: 'readonly',
        __dirname: 'readonly',
      },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // Le client Prisma brut contournerait le contexte RLS : r�serv� � core/db.ts et aux commandes serveur.
    files: ['src/**/*.ts'],
    ignores: ['src/core/db.ts', 'src/cli/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@prisma/client',
              importNames: ['PrismaClient'],
              message: 'Passez par le service Db (contexte RLS).',
            },
          ],
        },
      ],
    },
  },
];
