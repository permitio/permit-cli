# Changelog

## Unreleased

### Changes for CLI users

- `permit env template apply` and the template option in `permit init` now run the
  installed Terraform executable locally. Install Terraform on your PATH and remove
  `--local` from scripts. Apply auto-approves changes and discards the temporary state.
- The hosted `permit policy create ai` command has been removed. Use
  `permit policy create simple` to define resources, actions and roles interactively.
- The PDP Docker command reads the key from the environment. Dry runs omit the key.
- `permit env export` no longer lists internal helpers as subcommands.

### Development

- Use pnpm, Oxlint, Oxfmt, strict TypeScript and Vitest. See the
  [contributor guide](CONTRIBUTING.md#local-development) for local checks.
- GitHub Actions tests Node 22, 24 and 26. Published releases use a checked tarball and
  npm trusted publishing.
