// Renovate (via the hosted app) cannot write changeset files, and the catalog
// pins exact versions, so a bumped runtime or peer dep never reaches users
// without a release. Before the release workflow runs Changesets, this writes
// a patch changeset for every Renovate commit since the last release that
// changed a catalog entry a public package depends on. The files are never
// committed: `changeset version` consumes them into the version PR, and they
// are regenerated on every push to main, so the result stays deterministic.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

import type { Catalog, WorkspacePackage } from './logic.ts';

import {
  changesetFileName,
  diffCatalogs,
  findLastRelease,
  planChangesets,
  renderChangeset,
} from './logic.ts';

const WORKSPACE_FILE = 'pnpm-workspace.yaml';
const PACKAGE_DIRS = ['packages', 'apps'];
const CHANGESET_DIR = '.changeset';
const RENOVATE_AUTHOR = 'renovate';

function git(...args: readonly string[]): string {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function catalogAt(revision: string): Catalog {
  try {
    const workspace: unknown = parse(git('show', `${revision}:${WORKSPACE_FILE}`));
    if (typeof workspace === 'object' && workspace !== null && 'catalog' in workspace) {
      // The catalog is a flat name -> version map by pnpm's schema.
      return (workspace.catalog ?? {}) as Catalog;
    }
    return {};
  } catch {
    // The file didn't exist yet at this revision.
    return {};
  }
}

function readWorkspacePackages(): readonly WorkspacePackage[] {
  return PACKAGE_DIRS.filter((dir) => existsSync(dir)).flatMap((dir) =>
    readdirSync(dir)
      .map((name) => join(dir, name, 'package.json'))
      .filter((manifest) => existsSync(manifest))
      // package.json fields we read match WorkspacePackage; extras are ignored.
      .map((manifest) => JSON.parse(readFileSync(manifest, 'utf8')) as WorkspacePackage),
  );
}

function renovateCommitsSinceRelease(): readonly string[] {
  const release = findLastRelease(git('log', '--format=%H%x09%s'));
  const range = release === undefined ? 'HEAD' : `${release}..HEAD`;
  const log = git(
    'log',
    '--reverse',
    '--format=%H',
    `--author=${RENOVATE_AUTHOR}`,
    range,
    '--',
    WORKSPACE_FILE,
  );
  return log === '' ? [] : log.split('\n');
}

function writeChangesetsFor(commit: string, packages: readonly WorkspacePackage[]): number {
  const changes = diffCatalogs(catalogAt(`${commit}^`), catalogAt(commit));
  const planned = planChangesets(changes, packages);
  for (const changeset of planned) {
    writeFileSync(
      join(CHANGESET_DIR, changesetFileName(commit, changeset.packageName)),
      renderChangeset(changeset),
    );
  }
  return planned.length;
}

const packages = readWorkspacePackages();
const written = renovateCommitsSinceRelease().reduce(
  (total, commit) => total + writeChangesetsFor(commit, packages),
  0,
);

// oxlint-disable-next-line no-console
console.log(`Wrote ${written} Renovate changeset(s).`);
