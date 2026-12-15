import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrototypeDocumentSchema } from '@cwm/contracts';
import { acquireDataFileOwnership } from '@cwm/repositories';
import { SEED_NAMES, buildSeed, isSeedName } from './seeds';

export interface SeedFileOperations {
  mkdir(path: string, options: { recursive: true }): Promise<unknown>;
  writeFile(path: string, data: string, encoding: 'utf8'): Promise<void>;
  rename(from: string, to: string): Promise<void>;
}

export interface WriteSeedOptions {
  targetPath?: string;
  fileOperations?: SeedFileOperations;
  /**
   * Slice 87: keep only the first persona and that persona's workspace. The hosted host's
   * first boot writes the default seed this way, so the public workspace starts with its one
   * owner and no strangers' empty workspaces.
   */
  ownerOnly?: boolean;
}

/**
 * The document with every persona but the first removed, together with the workspaces they own
 * and anything that names them. Refuses, rather than leaving a dangling reference, when a
 * removed persona still owns content: the result must load under the store's integrity checks.
 */
export const ownerOnlyDocument = <T extends ReturnType<typeof buildSeed>>(document: T): T => {
  const owner = document.users[0];
  if (owner === undefined) throw new RangeError('the seed has no users');
  const others = new Set(document.users.slice(1).map(({ id }) => id as string));
  const otherWorkspaces = new Set(document.workspaces.filter(({ id }) => id !== owner.workspaceId).map(({ id }) => id as string));
  const mentions = (row: unknown): boolean =>
    Object.values(row as Record<string, unknown>).some((value) => typeof value === 'string' && (others.has(value) || otherWorkspaces.has(value)));
  for (const [key, rows] of Object.entries(document)) {
    if (!Array.isArray(rows) || key === 'users' || key === 'workspaces') continue;
    const stray = rows.find(mentions);
    if (stray !== undefined) throw new RangeError(`ownerOnly: ${key} still references a removed persona`);
  }
  return {
    ...document,
    users: [owner],
    workspaces: document.workspaces.filter(({ id }) => id === owner.workspaceId),
  };
};

export const DEFAULT_SEED_NAME = 'personal-workspace';
export const DEFAULT_DATA_PATH = fileURLToPath(new URL('../../../.prototype/data.json', import.meta.url));

const nodeFileOperations: SeedFileOperations = { mkdir, writeFile, rename };

const resolveSeedName = (value: string | undefined) => {
  const seedName = value ?? DEFAULT_SEED_NAME;
  if (!isSeedName(seedName)) {
    throw new RangeError(`Unknown seed "${seedName}". Valid seeds: ${SEED_NAMES.join(', ')}`);
  }
  return seedName;
};

export const writeSeedFile = async (seedNameInput?: string, options: WriteSeedOptions = {}): Promise<void> => {
  const seedName = resolveSeedName(seedNameInput);
  const targetPath = options.targetPath ?? DEFAULT_DATA_PATH;
  const fileOperations = options.fileOperations ?? nodeFileOperations;
  const seed = buildSeed(seedName);
  const document = PrototypeDocumentSchema.parse(options.ownerOnly === true ? ownerOnlyDocument(seed) : seed);
  const temporaryPath = `${targetPath}.tmp`;

  await fileOperations.mkdir(dirname(targetPath), { recursive: true });
  await fileOperations.writeFile(temporaryPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  await fileOperations.rename(temporaryPath, targetPath);
};

/**
 * `writeSeedFile` as an owned writer: the seed and reset CLIs' entry. It refuses at once with
 * `data_file_in_use:` while a host or any other writer owns the target, before reading or writing
 * anything. `writeSeedFile` itself stays ownership-free because `loadPersistence` calls it inside
 * its caller's ownership (docs/decisions/2026-09-one-writer-per-data-file.md).
 */
export const seedDataFileOwned = async (seedNameInput?: string, options: WriteSeedOptions = {}): Promise<void> => {
  const ownership = await acquireDataFileOwnership(options.targetPath ?? DEFAULT_DATA_PATH, { kind: 'seed' });
  try {
    await writeSeedFile(seedNameInput, options);
  } finally {
    await ownership.release();
  }
};

const run = async (): Promise<void> => {
  const [seedName, ...extraArguments] = process.argv.slice(2);
  if (extraArguments.length > 0) {
    throw new RangeError(`Expected one seed name. Valid seeds: ${SEED_NAMES.join(', ')}`);
  }
  await seedDataFileOwned(seedName);
  process.stdout.write(`Loaded seed "${seedName ?? DEFAULT_SEED_NAME}" into ${DEFAULT_DATA_PATH}\n`);
};

const invokedPath = process.argv[1] === undefined ? undefined : resolve(process.argv[1]);
if (invokedPath === resolve(fileURLToPath(import.meta.url))) {
  run().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
