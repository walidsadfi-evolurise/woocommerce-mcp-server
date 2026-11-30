# Releasing

A release is a tag. Pushing `vX.Y.Z` runs `.github/workflows/release.yml`, which checks the code, builds
the multi-arch image on ghcr.io, creates the GitHub release and publishes `server.json` to the
[MCP Registry](https://registry.modelcontextprotocol.io).

## Checklist

1. Bump the version in three places, to the same value: `package.json` (then `npm install` to refresh
   the lockfile), `server.json` (`version` and the tag at the end of the image `identifier`), `CHANGELOG.md`.
2. `npm run check`
3. Merge to `main`, then `git tag vX.Y.Z && git push origin vX.Y.Z`.

The workflow refuses to go further if the tag, `package.json` and `server.json` disagree.

## npm

Publishing to npm uses [trusted publishing](https://docs.npmjs.com/trusted-publishers/): GitHub Actions
proves its identity to npm with a short-lived OIDC token, so no npm token is stored in this repository.

A trusted publisher is configured from the package's own settings page on npmjs.com, so the first
version is published by hand, once:

```bash
npm login                       # the account that owns the @evolurise scope
git checkout vX.Y.Z && npm ci && npm run check
npm publish --access public
```

Then, on npmjs.com, open the package → Settings → Trusted publisher → GitHub Actions and enter:

| Field | Value |
|---|---|
| Organization or user | `walidsadfi-evolurise` |
| Repository | `woocommerce-mcp-server` |
| Workflow filename | `release.yml` |

From the next tag on, the workflow sees the package on npm and publishes each release itself, with
provenance. If that step fails, the image, the GitHub release and the registry entry are still
published and the run ends red with a pointer to this configuration.
