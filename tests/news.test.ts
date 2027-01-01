// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newsReleases } from '../src/content/news';
import { validateNewsReleases } from '../src/lib/news';
import type { NewsRelease } from '../src/types/news';

function release(version: string, groups: NewsRelease['groups'] = [{ title: 'Улучшения', items: ['Пункт'] }]): NewsRelease {
    return { version, groups };
}

const valid: readonly NewsRelease[] = [release('0.10.0'), release('0.9.1'), release('0.9.0'), release('0.1.0')];

describe('validateNewsReleases', () => {
    it('accepts a valid newest-first list that contains the current version', () => {
        expect(validateNewsReleases(valid, '0.9.1')).toEqual([]);
    });

    it('accepts entries above the current version (News PR merged before the Release PR)', () => {
        expect(validateNewsReleases(valid, '0.9.0')).toEqual([]);
    });

    it('reports a missing current version with the file to edit', () => {
        expect(validateNewsReleases(valid, '0.4.0')).toEqual([
            'No News entry for version 0.4.0. Add one to src/content/news.ts (use the release-news skill) '
            + 'in a separate PR before merging the Release PR.'
        ]);
    });

    it('reports a missing current version for an empty list', () => {
        const problems = validateNewsReleases([], '0.3.0');
        expect(problems).toHaveLength(1);
        expect(problems[0]).toContain('No News entry for version 0.3.0');
        expect(problems[0]).toContain('src/content/news.ts');
    });

    it.each(['v0.3.0', '0.3', '0.3.0-beta.1', '0.3.0+build', '01.3.0', ' 0.3.0', '', '0.3.0.1'])(
        'rejects the non-plain SemVer version %j', (version) => {
            const problems = validateNewsReleases([release('1.0.0'), release(version)], '1.0.0');
            expect(problems).toEqual([`Version ${JSON.stringify(version)} is not plain X.Y.Z SemVer.`]);
        });

    it('reports duplicate versions', () => {
        const problems = validateNewsReleases([release('0.3.0'), release('0.2.0'), release('0.2.0')], '0.3.0');
        expect(problems).toContain('Version 0.2.0 appears more than once.');
    });

    it('reports entries that are not strictly descending', () => {
        expect(validateNewsReleases([release('0.2.0'), release('0.3.0')], '0.3.0')).toEqual([
            'Entries must be newest first: 0.3.0 follows 0.2.0.'
        ]);
    });

    it('compares versions numerically, so 0.9.0 before 0.10.0 is out of order', () => {
        expect(validateNewsReleases([release('0.9.0'), release('0.10.0')], '0.10.0')).toEqual([
            'Entries must be newest first: 0.10.0 follows 0.9.0.'
        ]);
    });

    it('compares major and patch numerically too', () => {
        expect(validateNewsReleases([release('10.0.0'), release('9.0.0'), release('9.0.10'), release('9.0.2')], '10.0.0'))
            .toEqual(['Entries must be newest first: 9.0.10 follows 9.0.0.']);
    });

    it('reports a release without groups', () => {
        expect(validateNewsReleases([release('0.3.0', [])], '0.3.0')).toEqual(['Version 0.3.0 has no groups.']);
    });

    it('reports a blank group title', () => {
        expect(validateNewsReleases([release('0.3.0', [{ title: '  ', items: ['Пункт'] }])], '0.3.0'))
            .toEqual(['Version 0.3.0, group 1 has a blank title.']);
    });

    it('reports a group without items', () => {
        expect(validateNewsReleases([release('0.3.0', [{ title: 'Улучшения', items: ['Пункт'] }, { title: 'Оформление', items: [] }])], '0.3.0'))
            .toEqual(['Version 0.3.0, group 2 has no items.']);
    });

    it('reports a blank item', () => {
        expect(validateNewsReleases([release('0.3.0', [{ title: 'Улучшения', items: ['Пункт', '\t'] }])], '0.3.0'))
            .toEqual(['Version 0.3.0, group 1, item 2 is blank.']);
    });

    it('accepts an item with a link and reports one whose whole text is blank', () => {
        const linked = ['Страница «', { label: 'Инструкция', to: '/guide' }, '».'];
        expect(validateNewsReleases([release('0.3.0', [{ title: 'Улучшения', items: [linked, [' ', { label: ' ', to: '/guide' }]] }])], '0.3.0'))
            .toEqual(['Version 0.3.0, group 1, item 2 is blank.']);
    });
});

describe('News release gate', () => {
    const packageVersion = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: unknown }).version;
    const manifestVersion = (JSON.parse(readFileSync('.release-please-manifest.json', 'utf8')) as Record<string, unknown>)['.'];

    it('fails for a package version that has no News entry', () => {
        expect(validateNewsReleases(newsReleases, '999.0.0')).toEqual([
            'No News entry for version 999.0.0. Add one to src/content/news.ts (use the release-news skill) '
            + 'in a separate PR before merging the Release PR.'
        ]);
    });

    it('has a valid News entry for the package.json version', () => {
        expect(typeof packageVersion).toBe('string');
        expect(packageVersion, 'package.json version equals the Release Please manifest version').toBe(manifestVersion);
        expect(validateNewsReleases(newsReleases, packageVersion as string)).toEqual([]);
    });
});
