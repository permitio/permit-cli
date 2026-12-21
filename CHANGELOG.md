# Changelog

## Unreleased

### Changes for CLI users

- `permit --version` and `permit --help` report the installed CLI’s version and description
  even when you run them from inside another Node.js project.
- `permit env template apply` and `permit init` use Permit APIs to create missing policy
  objects. Remove `--local` from scripts. No Terraform installation is required. List the
  eight bundled templates offline with `permit env template list` without an API key.
- `permit env export` generates HCL for `permitio/permit-io` 1.2.0. It preserves role grants,
  action groups and condition set rules and stops on incomplete policy data. Review the
  [provider upgrade guide][provider-upgrade] before using existing Terraform state.
- `permit env data-migration` copies data between environments in one project.
  `permit env copy --data-migration` copies policy first. Conflicts stop the transfer by
  default. Review partial results before retrying because successful writes remain.
- `permit api users list --include-resource-instance-roles` shows instance assignments.
  `--all` reads every page. Adding policy permissions keeps existing grants.
- `permit test run audit` replays each logged request with its context. It reports differences
  separately from incomplete runs and supports separate source and target credentials.
- `permit test generate e2e` supports RBAC and ABAC together. Use `--dry-run` to avoid writes
  to Permit and `--snippet` to generate a Jest, Vitest or pytest test.
- Browser login times out and gives instructions for headless sessions. `permit graph`
  keeps the HTML file available if the browser cannot open.
- The hosted `permit policy create ai` command has been removed. Use
  `permit policy create simple` to define resources, actions and roles interactively.
- Application examples and generated tests read `PERMIT_API_KEY` at runtime. Remove `--api-key`
  from `permit test generate code-sample` and set that variable in the test environment.
- The PDP Docker command reads the key from the environment. Dry runs omit the key.
- `permit env export` no longer lists internal helpers as subcommands.
- Use the documented long flags instead of multi-character shortcuts such as `-ua`,
  `-ra`, `-userId` and `-cols`. Their equivalents are `--user-attributes`,
  `--resource-attributes`, `--key` and `--create-column-resources`.
  Proxy mapping flags start with two dashes, for example `--mapping-rules`.

### Development

- Use pnpm, Oxlint, Oxfmt, strict TypeScript and Vitest. See the
  [contributor guide](CONTRIBUTING.md#local-development) for local checks.
- GitHub Actions tests Node 22, 24 and 26. Published releases use a checked tarball and
  npm trusted publishing.
- Security and release notifications include Slack summaries and links to the relevant runs.

[provider-upgrade]: https://github.com/permitio/terraform-provider-permit-io/blob/v1.1.0/docs/guides/version-1-upgrade.md
