export type Catalog = Readonly<Record<string, string>>;

export interface CatalogChange {
  readonly name: string;
  readonly from?: string;
  readonly to: string;
}

export interface WorkspacePackage {
  readonly name: string;
  readonly private?: boolean;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

const CATALOG_SPECIFIERS = new Set(['catalog:', 'catalog:default']);
const RELEASE_SUBJECT_PREFIX = 'chore: version packages';

/** Entries added or changed in `after`. Removals publish nothing, so they are skipped. */
export function diffCatalogs(before: Catalog, after: Catalog): readonly CatalogChange[] {
  return Object.entries(after)
    .filter(([name, to]) => before[name] !== to)
    .map(([name, to]) => ({ name, from: before[name], to }));
}

// Only runtime and peer deps end up in the published manifest; dev deps don't.
function usesFromCatalog(pkg: WorkspacePackage, dependency: string): boolean {
  return [pkg.dependencies, pkg.peerDependencies].some((deps) => {
    const specifier = deps?.[dependency];
    return specifier !== undefined && CATALOG_SPECIFIERS.has(specifier);
  });
}

export interface PlannedChangeset {
  readonly packageName: string;
  readonly changes: readonly CatalogChange[];
}

/** One changeset per public package whose published manifest changes, listing only its deps. */
export function planChangesets(
  changes: readonly CatalogChange[],
  packages: readonly WorkspacePackage[],
): readonly PlannedChangeset[] {
  return packages
    .filter((pkg) => pkg.private !== true)
    .map((pkg) => ({
      packageName: pkg.name,
      changes: changes.filter((change) => usesFromCatalog(pkg, change.name)),
    }))
    .filter((planned) => planned.changes.length > 0)
    .toSorted((a, b) => a.packageName.localeCompare(b.packageName));
}

function describeChange(change: CatalogChange): string {
  return change.from === undefined
    ? `- \`${change.name}\` ${change.to}`
    : `- \`${change.name}\` from ${change.from} to ${change.to}`;
}

export function renderChangeset({ packageName, changes }: PlannedChangeset): string {
  const summary = changes.map((change) => describeChange(change));
  return [
    '---',
    `'${packageName}': patch`,
    '---',
    '',
    'Update dependencies:',
    '',
    ...summary,
    '',
  ].join('\n');
}

/** File name for a package's changeset from one commit, e.g. `renovate-abc123-chanom-cli.md`. */
export function changesetFileName(commit: string, packageName: string): string {
  const slug = packageName.replace('@', '').replaceAll('/', '-');
  return `renovate-${commit.slice(0, 10)}-${slug}.md`;
}

/** Hash of the newest release commit in `git log --format=%H%x09%s` output. */
export function findLastRelease(log: string): string | undefined {
  for (const line of log.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab !== -1 && line.slice(tab + 1).startsWith(RELEASE_SUBJECT_PREFIX)) {
      return line.slice(0, tab);
    }
  }
  return undefined;
}
