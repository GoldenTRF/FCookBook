import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const isSha = value => typeof value === 'string' && value.length === 40 && /^[a-f0-9]{40}$/.test(value);
const isVersion = value => typeof value === 'string' && value.trim() === value &&
  /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(value) && value !== '0.0.0';

function validateInput({ repository, revision, token }) {
  if (typeof repository !== 'string' || repository.trim() !== repository ||
      !/^[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(repository) ||
      !isSha(revision) ||
      typeof token !== 'string' || !token.trim()) {
    throw new Error('Invalid release input.');
  }
}

function githubRequest({ repository, token, fetcher = fetch }) {
  return async (path, method = 'GET', body, allowMissing = false) => {
    const response = await fetcher(`https://api.github.com/repos/${repository}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    if (allowMissing && response.status === 404) return null;
    if (!response.ok) throw new Error(`GitHub API request failed (${response.status}). ${method} ${path.split('?')[0]}`);
    if (response.status === 204) return null;
    return response.json();
  };
}

async function pages(request, path, field) {
  const results = [];
  for (let page = 1; ; page++) {
    const response = await request(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    const items = field ? response[field] : response;
    results.push(...items);
    if (items.length < 100) return results;
  }
}

async function pendingCandidate(request) {
  const issues = await pages(request, '/issues?state=closed&labels=autorelease%3A%20pending');
  const candidates = [];
  for (const issue of issues) {
    if (!issue.pull_request) continue;
    const pull = await request(`/pulls/${issue.number}`);
    if (pull.merged && pull.merged_at) candidates.push(pull);
  }
  if (!candidates.length) return null;
  if (candidates.length !== 1) throw new Error('Multiple merged pending release candidates.');
  return candidates[0];
}

function validateCandidate(candidate, repository, revision) {
  if (!isSha(candidate.merge_commit_sha) || !isSha(candidate.head?.sha) ||
      candidate.merge_commit_sha !== revision || candidate.user?.login !== 'github-actions[bot]' || candidate.user?.type !== 'Bot' ||
      candidate.head?.ref !== 'release-please--branches--master--components--f-cookbook' ||
      candidate.base?.ref !== 'master' || candidate.base?.repo?.full_name !== repository || candidate.head?.repo?.full_name !== repository ||
      candidate.draft || candidate.state !== 'closed' || !candidate.labels?.some(label => label.name === 'autorelease: pending')) {
    throw new Error('Release candidate is not an approved merged Release Please PR.');
  }
}

function releaseVersion(directory) {
  const version = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')).version;
  const lock = JSON.parse(readFileSync(join(directory, 'package-lock.json'), 'utf8'));
  const manifest = JSON.parse(readFileSync(join(directory, '.release-please-manifest.json'), 'utf8'));
  if (!isVersion(version) || lock.version !== version || lock.packages?.['']?.version !== version ||
      manifest['.'] !== version || Object.keys(manifest).length !== 1) {
    throw new Error('Release version files and PR title must agree.');
  }
  return version;
}

async function recoverPublished(request, revision, directory) {
  if (!existsSync(join(directory, 'package.json'))) return { released: false };
  const version = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')).version;
  if (!isVersion(version)) return { released: false };
  const tag = `v${version}`;
  const release = await request(`/releases/tags/${tag}`, 'GET', undefined, true);
  if (!release || release.tag_name !== tag || release.target_commitish !== revision || release.draft || release.prerelease) {
    return { released: false };
  }
  const reference = await request(`/git/ref/tags/${tag}`, 'GET', undefined, true);
  if (reference?.object?.type !== 'commit' || reference.object.sha !== revision) return { released: false };
  releaseVersion(directory);
  return { released: true, tag, revision };
}

export async function selectReleaseRevision(options) {
  validateInput(options);
  const request = githubRequest(options);
  await request('/git/ref/heads/master');
  const candidate = await pendingCandidate(request);
  if (!candidate) return { revision: options.revision };
  validateCandidate(candidate, options.repository, candidate.merge_commit_sha);
  return { revision: candidate.merge_commit_sha };
}

export async function publishRelease({ repository, revision, token, directory = '.', fetcher = fetch }) {
  validateInput({ repository, revision, token });
  const request = githubRequest({ repository, token, fetcher });
  await request('/git/ref/heads/master');
  const candidate = await pendingCandidate(request);
  if (!candidate) return recoverPublished(request, revision, directory);
  validateCandidate(candidate, repository, revision);
  const version = releaseVersion(directory);
  if (candidate.title !== `chore(master): release ${version}`) {
    throw new Error('Release version files and PR title must agree.');
  }
  const tag = `v${version}`;
  const lines = readFileSync(join(directory, 'CHANGELOG.md'), 'utf8').split(/\r?\n/);
  const start = lines.findIndex(line => line.startsWith(`## [${version}]`) || line === `## ${version}` || line.startsWith(`## ${version} `));
  const end = lines.findIndex((line, index) => index > start && /^## /.test(line));
  const section = lines.slice(start, end < 0 ? undefined : end);
  if (start < 0 || !section.slice(1).join('\n').trim()) throw new Error('Release changelog section is missing or empty.');
  const notes = section.join('\n').trim();
  const runs = await pages(request, `/actions/workflows/ci.yml/runs?head_sha=${candidate.head.sha}&event=pull_request`, 'workflow_runs');
  const latest = runs.filter(run => run.event === 'pull_request' && run.head_sha === candidate.head.sha &&
    run.path === '.github/workflows/ci.yml' && run.head_repository?.full_name === repository &&
    Array.isArray(run.pull_requests) && (run.pull_requests.length === 0 || run.pull_requests.some(pull => pull.number === candidate.number)))
    .sort((a, b) => b.id - a.id || b.run_attempt - a.run_attempt)[0];
  if (!latest || latest.status !== 'completed' || latest.conclusion !== 'success') {
    throw new Error('Successful actual-head CI is required.');
  }
  if (latest.pull_requests.length === 0) {
    const associated = await pages(request, `/commits/${candidate.head.sha}/pulls`);
    if (!associated.some(pull => pull.number === candidate.number && pull.head?.sha === candidate.head.sha &&
      pull.head?.ref === candidate.head.ref && pull.base?.ref === candidate.base.ref &&
      pull.head?.repo?.full_name === repository && pull.base?.repo?.full_name === repository)) {
      throw new Error('Successful actual-head CI is required.');
    }
  }
  await request('/git/ref/heads/master');
  const comparison = await request(`/compare/${revision}...master`);
  if (!['identical', 'ahead'].includes(comparison.status) || comparison.base_commit?.sha !== revision) {
    throw new Error('Candidate must be an ancestor of current master.');
  }
  const existingTag = await request(`/git/ref/tags/${tag}`, 'GET', undefined, true);
  const existingRelease = await request(`/releases/tags/${tag}`, 'GET', undefined, true);
  if ((existingTag && (existingTag.object?.type !== 'commit' || existingTag.object?.sha !== revision)) ||
      (existingRelease && (!existingTag || existingRelease.tag_name !== tag || existingRelease.target_commitish !== revision ||
        existingRelease.draft || existingRelease.prerelease))) {
    throw new Error('Existing publication does not match verified release.');
  }
  if (!existingTag) await request('/git/refs', 'POST', { ref: `refs/tags/${tag}`, sha: revision });
  const pinnedTag = await request(`/git/ref/tags/${tag}`);
  if (pinnedTag.object?.type !== 'commit' || pinnedTag.object?.sha !== revision) {
    throw new Error('Release tag moved during publication.');
  }
  if (!existingRelease) {
    await request('/releases', 'POST', { tag_name: tag, target_commitish: revision, name: tag, body: notes,
      draft: false, prerelease: false, make_latest: 'true' });
  }
  await request(`/issues/${candidate.number}/labels`, 'POST', { labels: ['autorelease: tagged'] });
  await request(`/issues/${candidate.number}/labels/autorelease%3A%20pending`, 'DELETE');
  return { released: true, tag, revision };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== 'select') || !process.env.GITHUB_OUTPUT?.trim()) {
    throw new Error('Invalid release CLI invocation.');
  }
  const options = { repository: process.env.GITHUB_REPOSITORY, revision: process.env.RELEASE_REVISION, token: process.env.GITHUB_TOKEN };
  const selecting = args[0] === 'select';
  const result = await (selecting ? selectReleaseRevision(options) : publishRelease(options));
  const output = selecting ? `revision=${result.revision}\n` : result.released
    ? `release_created=true\ntag=${result.tag}\nrevision=${result.revision}\n` : 'release_created=false\n';
  appendFileSync(process.env.GITHUB_OUTPUT, output);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(`Release automation failed: ${error.message}`);
    process.exitCode = 1;
  });
}
