import { randomUUID } from 'node:crypto';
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
 *
 * A recorded `sub` counts only while its email is still in `CWM_OWNER_EMAILS`, so taking an
 * email off the allowlist (and restarting) ends that person's sessions and agent tokens.
 */
export interface OwnerBinding {
  has(sub: string): boolean;
  bind(sub: string, email: string): Promise<void>;
}

interface BindingFile {
  owners: { sub: string; email: string }[];
}

export const ownerBindingPath = (dataFile: string): string => join(dirname(dataFile), 'auth.json');

export const loadOwnerBinding = async (path: string, allowlist: ReadonlySet<string>): Promise<OwnerBinding> => {
  let file: BindingFile = { owners: [] };
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8')) as BindingFile;
    if (Array.isArray(parsed.owners)) file = { owners: parsed.owners.filter((o) => typeof o?.sub === 'string') };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const emailOf = new Map(file.owners.map(({ sub, email }) => [sub, String(email).toLowerCase()]));
  // Writes run one at a time, so two sign-ins at once can't interleave their renames.
  let writes: Promise<void> = Promise.resolve();

  return {
    has: (sub) => {
      const email = emailOf.get(sub);
      return email !== undefined && allowlist.has(email);
    },
    bind: (sub, email) => {
      const write = writes.then(async () => {
        if (emailOf.has(sub)) return;
        const next = { owners: [...file.owners, { sub, email: email.toLowerCase() }] };
        await mkdir(dirname(path), { recursive: true });
        const temp = `${path}.${randomUUID()}.tmp`;
        await writeFile(temp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
        await rename(temp, path);
        // Only once it is on disk, so memory never claims a binding the file lacks.
        file = next;
        emailOf.set(sub, email.toLowerCase());
      });
      writes = write.catch(() => undefined);
      return write;
    },
  };
};
