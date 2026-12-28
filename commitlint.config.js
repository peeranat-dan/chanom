export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      2,
      'always',
      [
        'ana', // packages/analytics
        'cli', // packages/cli
        'cca', // packages/create-chanom-app
        'dc', // packages/dev-config
        'deps', // dependency updates (Renovate)
        'env', // packages/env
        'internal', // packages/internal
        'logger', // packages/logger
        'tsconfig', // packages/tsconfig
        'utils', // packages/utils
        'vc', // packages/vite-config
        'vscode', // .vscode
        'zed', // .zed
      ],
    ],
  },
};
