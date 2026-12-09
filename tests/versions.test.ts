// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isNewerVersion, parseVersion } from '../src/lib/versions';

describe('parseVersion', () => {
    it.each([
        ['0.0.0', [0, 0, 0]],
        ['0.3.0', [0, 3, 0]],
        ['1.2.3', [1, 2, 3]],
        ['10.20.30', [10, 20, 30]]
    ] as const)('parses plain X.Y.Z %j', (version, expected) => {
        expect(parseVersion(version)).toEqual(expected);
    });

    it.each(['', ' ', 'v1.2.3', '1.2', '1.2.3.4', '-1.2.3', '01.2.3', '1.02.3', '1.2.03', '1.2.3-beta', '1.2.3+build',
        ' 1.2.3', '1.2.3 ', '1.2.3\n', '1.2.a', '1..3'])('rejects the non-plain version %j', (version) => {
        expect(parseVersion(version)).toBeNull();
    });
});

describe('isNewerVersion', () => {
    it.each([
        ['0.3.1', '0.3.0'],
        ['0.4.0', '0.3.9'],
        ['1.0.0', '0.99.99'],
        ['0.10.0', '0.9.0'],
        ['0.2.10', '0.2.9']
    ])('%s is newer than %s', (candidate, baseline) => {
        expect(isNewerVersion(candidate, baseline)).toBe(true);
    });

    it.each([
        ['0.3.0', '0.3.0'],
        ['0.3.0', '0.3.1'],
        ['0.9.0', '0.10.0'],
        ['0.99.99', '1.0.0']
    ])('%s is not newer than %s', (candidate, baseline) => {
        expect(isNewerVersion(candidate, baseline)).toBe(false);
    });

    it.each([
        ['1.0.0-beta', '0.1.0'],
        ['1.0.0', 'v0.1.0'],
        ['', '0.1.0'],
        ['1.0.0', '']
    ])('returns false when either version is invalid (%j vs %j)', (candidate, baseline) => {
        expect(isNewerVersion(candidate, baseline)).toBe(false);
    });
});
