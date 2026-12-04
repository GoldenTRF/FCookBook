// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('project toolchain policy', () => {
    it('pins the verified Node 24 LTS patch for user-managed setup', () => {
        const version = existsSync('.nvmrc') ? readFileSync('.nvmrc', 'utf8').trim() : '';

        expect(version, '.nvmrc must pin the verified Linux x64 Node release').toBe('24.23.0');
    });

    it('declares the verified Node and bundled npm compatibility floors', () => {
        const manifest = JSON.parse(readFileSync('package.json', 'utf8'));

        expect(manifest.engines).toEqual({
            node: '>=24.23.0 <25',
            npm: '>=11.21.3 <12'
        });
    });

    it('keeps locked root engine metadata aligned with the project policy', () => {
        const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
        const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));

        expect(lock.packages[''].engines).toEqual(manifest.engines);
    });
});
