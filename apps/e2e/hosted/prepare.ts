import { rmSync } from 'node:fs';
import { HOSTED_DATA_DIR } from './ports';

/** Slice 87: every hosted run starts from a first boot: the owner-only seed and no owner binding yet. */
rmSync(HOSTED_DATA_DIR, { recursive: true, force: true });
