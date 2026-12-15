import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/**
 * Which WorkOS users are the hosted workspace's owner (Slice 87).
 *
 * Agent access tokens carry a `sub` but no email, and the allowlist is emails, so the browser
 * sign-in is where the two meet: a verified, allowlisted sign-in records its `sub` here, and
 * an agent token is accepted only for a recorded `sub`.
 *
 * `auth.json` sits beside the data file and belongs to the host's auth module, not to the
 * schema-v6 document: the domain never sees it, and reseeding the workspace leaves it alone.
 */
export interface OwnerBinding {
  has(sub: string): boolean;
  bind(sub: string, email: string): Promise<void>;
}

interface BindingFile {
  owners: { sub: string; email: string }[];
}

export const ownerBindingPath = (dataFile: string): string => join(dirname(dataFile), 'auth.json');

export const loadOwnerBinding = async (path: string): Promise<OwnerBinding> => {
  let file: BindingFile = { owners: [] };
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8')) as BindingFile;
    if (Array.isArray(parsed.owners)) file = { owners: parsed.owners.filter((o) => typeof o?.sub === 'string') };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const subs = new Set(file.owners.map(({ sub }) => sub));

  return {
    has: (sub) => subs.has(sub),
    bind: async (sub, email) => {
      if (subs.has(sub)) return;
      subs.add(sub);
      file = { owners: [...file.owners, { sub, email }] };
      await mkdir(dirname(path), { recursive: true });
      const temp = `${path}.${process.pid}.tmp`;
      await writeFile(temp, `${JSON.stringify(file, null, 2)}\n`, 'utf8');
      await rename(temp, path);
    },
  };
};
