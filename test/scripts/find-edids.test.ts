import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import type { ParsedEdid } from '#src/parser/edid';
import { findInterestingEdids } from '#src/scripts/find-edids';

import { FAKE_1080P60, fixChecksums } from '#test/edid-test-data';

describe('findInterestingEdids', () => {
  it.each(['absolute', 'relative'])(
    'opens captures from a %s path supplied as cwd',
    async (cwdKind) => {
      const directory = await mkdtemp(join(tmpdir(), 'find-edids-'));
      try {
        const filename = 'monitor % #.txt';
        const edid = fixChecksums(FAKE_1080P60).block0;
        const hex = edid.map((byte) => byte.toString(16).padStart(2, '0'));
        await writeFile(
          join(directory, filename),
          `edid-decode (hex):\n${hex.join(' ')}\n----------------\n`,
        );
        await mkdir(join(directory, 'directory.txt'));

        const visit = vi.fn<(parsed: ParsedEdid, path: string) => void>();
        const printAggregateValues = vi.fn();
        await findInterestingEdids({
          cwd:
            cwdKind === 'absolute'
              ? directory
              : relative(process.cwd(), directory),
          globPattern: '*.txt',
          visitors: [{ visit, printAggregateValues }],
        });

        expect(visit).toHaveBeenCalledTimes(1);
        const [parsed, path] = visit.mock.calls[0] ?? [];
        expect(parsed?.productInfo.productCode).toBe(
          FAKE_1080P60.expectedResults.productCode,
        );
        expect(path).toBe(filename);
        expect(printAggregateValues).toHaveBeenCalledTimes(1);
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
  );
});
