const title = process.env.PR_TITLE ?? '';
const format = /^(feat|fix|perf|refactor|test|docs|chore|ci|build|revert)(\([a-z0-9]+(?:[./-][a-z0-9]+)*\))?!?: \S.*$/u;

if (!/[\p{Cc}\p{Zl}\p{Zp}]/u.test(title) && format.test(title)) {
    console.log('PR title is valid.');
} else {
    console.error('Invalid PR title. Use type(scope): subject or type!: subject.');
    process.exitCode = 1;
}
