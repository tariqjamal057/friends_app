import base from '@friend-live/config/eslint/base.js';

export default [
  ...base,
  {
    ignores: ['dist/**', 'prisma/**'],
  },
];
