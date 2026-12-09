Vendored from https://github.com/vercel-labs/agent-skills (skills/web-design-guidelines), commit 5a37a6329fbad3666c3207392a6a7c0110e92efb, installed 2026-12-09 with owner approval.
Rules are bundled in references/command.md (SHA-256 d246b026f4f29b5823a9cc857f9edf3d2507002e055e32040cadeaf3b38e0234, verified); the skill does not fetch from the network. Unmodified.

Change: the upstream maintainer section "Updating the Guidelines" (curl/gh network commands) was moved here from SKILL.md. Agents never run it; updating the snapshot is an owner-approved action.

## Updating the Guidelines

To update the snapshot to a newer upstream version:

1. Get the latest commit SHA: `gh api repos/vercel-labs/web-interface-guidelines/commits/main --jq .sha`
2. Download it: `curl -fsSL https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/<SHA>/command.md -o references/command.md`
3. Review the changes, then update the Source URL and SHA-256 above (`shasum -a 256 references/command.md`)
4. Regenerate `skills/web-design-guidelines.zip` so it matches the updated folder

