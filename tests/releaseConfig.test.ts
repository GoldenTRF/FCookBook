// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function json(file: string): Record<string, unknown> {
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown> : {};
}

function rootPackageConfig(): Record<string, unknown> {
    return (json('release-please-config.json').packages as Record<string, Record<string, unknown>>)['.'];
}

describe('release bootstrap configuration', () => {
    it('proposes the first Node root release as 0.1.0 with plain v tags and no fabricated prior release', () => {
        expect(json('release-please-config.json')).toMatchObject({
            packages: { '.': { 'release-type': 'node', 'initial-version': '0.1.0',
                'include-component-in-tag': false, 'include-v-in-tag': true } }
        });
        expect(existsSync('.release-please-manifest.json'), 'initial manifest exists').toBe(true);
        const version = json('package.json').version;
        expect(version).toMatch(/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/);
        expect(json('.release-please-manifest.json')).toEqual(version === '0.0.0' ? {} : { '.': version });
        expect(json('package-lock.json')).toMatchObject({ version, packages: { '': { version } } });
        expect(json('release-please-config.json')).not.toHaveProperty('release-as');
        expect(json('release-please-config.json')).not.toHaveProperty('bootstrap-sha');
    });

    it('keeps pre-1.0 feature and breaking bumps minor and ordinary fixes patch', () => {
        expect(json('release-please-config.json')).toMatchObject({ packages: { '.': {
            'bump-minor-pre-major': true,
            'bump-patch-for-minor-pre-major': false
        } } });
    });

    it('lists every PR title commit type as a visible changelog section with standard headings', () => {
        expect(rootPackageConfig()['changelog-sections']).toEqual([
            { type: 'feat', section: 'Features', hidden: false },
            { type: 'fix', section: 'Bug Fixes', hidden: false },
            { type: 'perf', section: 'Performance Improvements', hidden: false },
            { type: 'revert', section: 'Reverts', hidden: false },
            { type: 'refactor', section: 'Code Refactoring', hidden: false },
            { type: 'docs', section: 'Documentation', hidden: false },
            { type: 'test', section: 'Tests', hidden: false },
            { type: 'build', section: 'Build System', hidden: false },
            { type: 'ci', section: 'Continuous Integration', hidden: false },
            { type: 'chore', section: 'Miscellaneous Chores', hidden: false }
        ]);
    });

    it('keeps changelog section types in sync with the types the PR title validator accepts', () => {
        const sections = (rootPackageConfig()['changelog-sections'] ?? []) as { type: string }[];
        const sectionTypes = sections.map(({ type }) => type);
        const accepts = (type: string) => spawnSync(process.execPath, ['scripts/validate-pr-title.mjs'], {
            encoding: 'utf8', env: { PATH: process.env.PATH, PR_TITLE: `${type}: x` }
        }).status === 0;
        const candidates = [...new Set([...sectionTypes,
            'feat', 'fix', 'perf', 'refactor', 'test', 'docs', 'chore', 'ci', 'build', 'revert', 'style', 'deps', 'release'])];
        const acceptedTypes = candidates.filter(accepts);
        expect(accepts('style'), 'unlisted type is rejected').toBe(false);
        expect(new Set(sectionTypes)).toEqual(new Set(acceptedTypes));
        expect(sectionTypes).toHaveLength(new Set(sectionTypes).size);
    });

    it('accepts aligned generated Release PR versions in normal test execution', () => {
        const directory = mkdtempSync(join(tmpdir(), 'release-config-compatibility-'));
        try {
            mkdirSync(join(directory, 'tests'));
            symlinkSync(resolve('node_modules'), join(directory, 'node_modules'), 'dir');
            writeFileSync(join(directory, 'tests/releaseConfig.test.ts'), readFileSync('tests/releaseConfig.test.ts'));
            writeFileSync(join(directory, 'release-please-config.json'), readFileSync('release-please-config.json'));
            for (const version of ['0.1.0', '0.1.1']) {
                writeFileSync(join(directory, 'package.json'), JSON.stringify({ name: 'fixture-cookbook', version, type: 'module' }));
                writeFileSync(join(directory, 'package-lock.json'), JSON.stringify({ version, packages: { '': { version } } }));
                writeFileSync(join(directory, '.release-please-manifest.json'), JSON.stringify({ '.': version }));
                const result = spawnSync(process.execPath, [resolve('node_modules/vitest/vitest.mjs'), 'run', 'tests/releaseConfig.test.ts', '-t', 'proposes the first'], {
                    cwd: directory, encoding: 'utf8', env: { PATH: process.env.PATH }
                });
                expect(result.error).toBeUndefined();
                expect(result.status, result.stdout + result.stderr).toBe(0);
                expect(result.stdout).toContain('1 passed');
            }
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
    });
});
