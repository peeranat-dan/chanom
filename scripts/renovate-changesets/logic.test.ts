import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { WorkspacePackage } from './logic.ts';

import {
  changesetFileName,
  diffCatalogs,
  findLastRelease,
  planChangesets,
  renderChangeset,
} from './logic.ts';

const PACKAGES: readonly WorkspacePackage[] = [
  { name: '@chanom/cli', dependencies: { effect: 'catalog:', yaml: 'catalog:' } },
  { name: '@chanom/vite-config', peerDependencies: { vite: 'catalog:default' } },
  { name: '@chanom/internal', private: true, dependencies: { effect: 'catalog:' } },
  { name: '@chanom/logger' },
];

describe('diffCatalogs', () => {
  it('returns changed and added entries, skipping unchanged and removed ones', () => {
    const changes = diffCatalogs(
      { effect: '4.1.5', vite: '8.1.0', removed: '1.0.0' },
      { effect: '4.1.6', vite: '8.1.0', added: '2.0.0' },
    );

    assert.deepEqual(changes, [
      { name: 'effect', from: '4.1.5', to: '4.1.6' },
      { name: 'added', from: undefined, to: '2.0.0' },
    ]);
  });
});

describe('planChangesets', () => {
  it('plans one changeset per public package, listing only the deps it uses', () => {
    const effect = { name: 'effect', from: '4.1.5', to: '4.1.6' };
    const vite = { name: 'vite', from: '8.1.0', to: '8.2.0' };

    assert.deepEqual(planChangesets([effect, vite], PACKAGES), [
      { packageName: '@chanom/cli', changes: [effect] },
      { packageName: '@chanom/vite-config', changes: [vite] },
    ]);
  });

  it('ignores private packages and dev-only deps', () => {
    const devOnly = { name: '@chanom/env', devDependencies: { vitest: 'catalog:' } };
    const packages: readonly WorkspacePackage[] = [...PACKAGES, devOnly];

    assert.deepEqual(planChangesets([{ name: 'vitest', to: '5.1.0' }], packages), []);
  });

  it('ignores deps not taken from the catalog', () => {
    const packages = [{ name: 'pkg', peerDependencies: { typescript: '>=5.8' } }];

    assert.deepEqual(planChangesets([{ name: 'typescript', to: '7.1.0' }], packages), []);
  });
});

describe('renderChangeset', () => {
  it('writes a patch entry and lists the version changes', () => {
    const changeset = renderChangeset({
      packageName: '@chanom/cli',
      changes: [
        { name: 'effect', from: '4.1.5', to: '4.1.6' },
        { name: 'cn', to: '0.6.0' },
      ],
    });

    assert.equal(
      changeset,
      [
        '---',
        "'@chanom/cli': patch",
        '---',
        '',
        'Update dependencies:',
        '',
        '- `effect` from 4.1.5 to 4.1.6',
        '- `cn` 0.6.0',
        '',
      ].join('\n'),
    );
  });
});

describe('changesetFileName', () => {
  it('combines the short commit and a slug of the package name', () => {
    assert.equal(
      changesetFileName('0123456789abcdef', '@chanom/cli'),
      'renovate-0123456789-chanom-cli.md',
    );
    assert.equal(
      changesetFileName('0123456789abcdef', 'create-chanom-app'),
      'renovate-0123456789-create-chanom-app.md',
    );
  });
});

describe('findLastRelease', () => {
  it('returns the newest version packages commit', () => {
    const log = [
      'aaa\tchore(deps): update effect to v4.1.6 (#101)',
      'bbb\tchore: version packages (@chanom/cli@0.5.2) (#99)',
      'ccc\tchore: version packages (@chanom/env@0.2.0) (#97)',
    ].join('\n');

    assert.equal(findLastRelease(log), 'bbb');
  });

  it('returns undefined when there has been no release', () => {
    assert.equal(findLastRelease('aaa\tfeat(cli): add thing'), undefined);
  });
});
