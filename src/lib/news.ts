import type { ContentItem } from '../types/content';
import type { NewsRelease } from '../types/news';
import { isNewerVersion, parseVersion } from './versions';

function plainText(item: ContentItem): string {
    return typeof item === 'string' ? item : item.map((part) => typeof part === 'string' ? part : part.label).join('');
}

/**
 * Checks the bundled News list against the released package version. Pure; returns human-readable problems,
 * an empty array means valid. Entries above `currentVersion` are allowed: the News PR for a release is merged
 * while master still carries the previous version.
 */
export function validateNewsReleases(releases: readonly NewsRelease[], currentVersion: string): string[] {
    const problems: string[] = [];
    if (!releases.some((release) => release.version === currentVersion)) {
        problems.push(`No News entry for version ${currentVersion}. Add one to src/content/news.ts `
            + '(use the release-news skill) in a separate PR before merging the Release PR.');
    }

    const seen = new Set<string>();
    let previous: string | null = null;
    for (const release of releases) {
        if (!parseVersion(release.version)) {
            problems.push(`Version ${JSON.stringify(release.version)} is not plain X.Y.Z SemVer.`);
        } else {
            if (seen.has(release.version)) problems.push(`Version ${release.version} appears more than once.`);
            else if (previous && isNewerVersion(release.version, previous)) {
                problems.push(`Entries must be newest first: ${release.version} follows ${previous}.`);
            }
            seen.add(release.version);
            previous = release.version;
        }

        if (release.groups.length === 0) problems.push(`Version ${release.version} has no groups.`);
        release.groups.forEach((group, groupIndex) => {
            const where = `Version ${release.version}, group ${groupIndex + 1}`;
            if (group.title.trim() === '') problems.push(`${where} has a blank title.`);
            if (group.items.length === 0) problems.push(`${where} has no items.`);
            group.items.forEach((item, itemIndex) => {
                if (plainText(item).trim() === '') problems.push(`${where}, item ${itemIndex + 1} is blank.`);
            });
        });
    }
    return problems;
}
