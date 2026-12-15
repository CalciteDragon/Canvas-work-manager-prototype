import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { acquireDataFileOwnership, DataFileInUseError, JsonDataStore } from '@cwm/repositories';
import { afterEach, describe, expect, it } from 'vitest';
import { ownerOnlyDocument, seedDataFileOwned, writeSeedFile } from './seed-cli';
import { buildSeed } from './seeds';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('seedDataFileOwned — the seed and reset CLIs are writers too', () => {
  it('refuses while another owner holds the file, with no side effects, and seeds after release', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'cwm-seed-owned-'));
    temporaryDirectories.push(directory);
    const targetPath = join(directory, 'data.json');
    await writeFile(targetPath, 'the owner\'s bytes');
    const ownership = await acquireDataFileOwnership(targetPath, { kind: 'http-host' });
    const listing = await readdir(directory);

    await expect(seedDataFileOwned('agent-heavy', { targetPath })).rejects.toBeInstanceOf(DataFileInUseError);
    await expect(seedDataFileOwned('agent-heavy', { targetPath })).rejects.toThrow(/^data_file_in_use: .*http-host/);
    expect(await readFile(targetPath, 'utf8')).toBe('the owner\'s bytes');
    expect(await readdir(directory)).toEqual(listing);

    await ownership.release();
    await seedDataFileOwned('agent-heavy', { targetPath });

    expect(JSON.parse(await readFile(targetPath, 'utf8'))).toMatchObject({ schemaVersion: expect.any(Number) });
    expect(await readdir(directory)).toEqual(['data.json']);
  });
});

describe('ownerOnly — the hosted first boot (Slice 87)', () => {
  it('writes the default seed with its first persona and workspace only, and it still loads', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'cwm-seed-owner-'));
    temporaryDirectories.push(directory);
    const targetPath = join(directory, 'data.json');

    await writeSeedFile(undefined, { targetPath, ownerOnly: true });
    const document = JSON.parse(await readFile(targetPath, 'utf8'));
    expect(document.users.map(({ id }: { id: string }) => id)).toEqual(['user-demo']);
    expect(document.workspaces.map(({ id }: { id: string }) => id)).toEqual(['workspace-demo']);
    expect(document.agentConnections).toEqual([]);
    expect(document.projects.length).toBeGreaterThan(0);
    await expect(JsonDataStore.load(targetPath)).resolves.toBeDefined();
  });

  it('refuses a seed where a removed persona still owns content', () => {
    const seed = buildSeed('personal-workspace');
    const strayed = { ...seed, projects: seed.projects.map((project) => ({ ...project, workspaceId: 'workspace-alex' })) } as typeof seed;
    expect(() => ownerOnlyDocument(strayed)).toThrow(/projects still references a removed persona/);
  });
});
