import type { NewsRelease } from '../types/news';

const PLAIN_SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function parseVersion(version: string): [number, number, number] | null {
    const match = PLAIN_SEMVER.exec(version);
    return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function compareVersions(left: readonly number[], right: readonly number[]): number {
    for (let index = 0; index < left.length; index += 1) {
        if (left[index] !== right[index]) return left[index] - right[index];
    }
    return 0;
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
    let previous: { version: string; parts: [number, number, number] } | null = null;
    for (const release of releases) {
        const parts = parseVersion(release.version);
        if (!parts) {
            problems.push(`Version ${JSON.stringify(release.version)} is not plain X.Y.Z SemVer.`);
        } else {
            if (seen.has(release.version)) problems.push(`Version ${release.version} appears more than once.`);
            else if (previous && compareVersions(previous.parts, parts) < 0) {
                problems.push(`Entries must be newest first: ${release.version} follows ${previous.version}.`);
            }
            seen.add(release.version);
            previous = { version: release.version, parts };
        }

        if (release.groups.length === 0) problems.push(`Version ${release.version} has no groups.`);
        release.groups.forEach((group, groupIndex) => {
            const where = `Version ${release.version}, group ${groupIndex + 1}`;
            if (group.title.trim() === '') problems.push(`${where} has a blank title.`);
            if (group.items.length === 0) problems.push(`${where} has no items.`);
            group.items.forEach((item, itemIndex) => {
                if (item.trim() === '') problems.push(`${where}, item ${itemIndex + 1} is blank.`);
            });
        });
    }
    return problems;
}
