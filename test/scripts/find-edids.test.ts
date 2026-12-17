import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import type { ParsedEdid } from '#src/parser/edid';
import { findInterestingEdids } from '#src/scripts/find-edids';

import { FAKE_1080P60, fixChecksums, loadEdidDump } from '#test/edid-test-data';

vi.mock(import('#test/edid-test-data'), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, loadEdidDump: vi.fn(actual.loadEdidDump) };
});

const captureHex = fixChecksums(FAKE_1080P60)
  .block0.map((byte) => byte.toString(16).padStart(2, '0'))
  .join(' ');
const captureText = `edid-decode (hex):\n${captureHex}\n----------------\n`;

describe('findInterestingEdids', () => {
  it.each(['absolute', 'relative'])(
    'opens captures from a %s path supplied as cwd',
    async (cwdKind) => {
      const directory = await mkdtemp(join(tmpdir(), 'find-edids-'));
      try {
        const filename = 'monitor % #.txt';
        await writeFile(join(directory, filename), captureText);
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

  it('continues the scan and prints aggregates after a capture read fails', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'find-edids-'));
    const loadCapture = vi.mocked(loadEdidDump);
    try {
      await writeFile(join(directory, 'first.txt'), captureText);
      await writeFile(join(directory, 'second.txt'), captureText);
      loadCapture.mockClear();
      loadCapture.mockRejectedValueOnce(
        Object.assign(new Error('Capture removed before read'), {
          code: 'ENOENT',
        }),
      );

      const visit = vi.fn<(parsed: ParsedEdid, path: string) => void>();
      const printAggregateValues = vi.fn();
      await findInterestingEdids({
        cwd: directory,
        globPattern: '*.txt',
        visitors: [{ visit, printAggregateValues }],
      });

      expect(loadCapture).toHaveBeenCalledTimes(2);
      expect(loadCapture.mock.calls[0]).not.toEqual(loadCapture.mock.calls[1]);
      expect(visit).toHaveBeenCalledTimes(1);
      const [parsed] = visit.mock.calls[0] ?? [];
      expect(parsed?.productInfo.productCode).toBe(
        FAKE_1080P60.expectedResults.productCode,
      );
      expect(printAggregateValues).toHaveBeenCalledTimes(1);
    } finally {
      loadCapture.mockReset();
      await rm(directory, { recursive: true, force: true });
    }
  });
});
