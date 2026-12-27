# Changelog

Published versions link to `@permitio/cli` on npm. Dates use UTC.

## [0.5.0] - 2026-12-27

### Added

- `permit init` has examples for PHP, C++ and Erlang, each with version 1.0.0 of the Permit SDK.

### Changed

- The Go example uses version 2 of the Permit Go SDK. Version 1 is deprecated.
- The Ruby example uses version 1 of the Permit Ruby SDK. The example of 0.4.1 stops at the start
  with that version.
- The C# example uses version 2.0.0 of the Permit .NET SDK, which needs .NET 10 or later. It is an
  ASP.NET Core app with one client for all requests.
- The Java install step selects version 3.1.0 of the Permit Java SDK.
- All examples but the one for C++ are web servers, and answer only requests from the same
  machine.
- The install step and the example are printed without a frame, so that they can be copied.

### Fixed

- The Go example answers 500 when the permission check fails. It answered 200 with an empty body.
- The Node.js example answers a failed check with a short text in place of a stack trace, and its
  install step includes `express`. The C# example answers 503 to a failed check in place of 403.
- Long lines of an example are no longer broken. The line breaks made the printed Python, Java and
  C# examples invalid.
- A name with an apostrophe or another special character is shown as it is, and cannot change the
  code of an example. Before, `O'Neil` was printed as `O&#x27;Neil`.
- The examples name a user without a first and last name by the key.

### Development

- GitHub Actions runs the C# example against a local server that stands in for the PDP.
- The workflows post their Slack messages with a shared action.

## [0.4.1] - 2026-12-24

### Changed

- The Java example in `permit init` uses the Permit Java SDK 3.0.0, which requires Java 17
  or later. The install step shows the `build.gradle` lines for the SDK and its Maven
  repository, `https://maven.permit.io`.

### Fixed

- The Java install step includes the SDK version. Gradle could not resolve the line shown
  by 0.4.0, which had none.
- The Java example says `is NOT PERMITTED to` when a check is denied. The HTTP status was
  already 403, but the text said `is PERMITTED to`.
- The Java example starts for a user without an email address.
- The .NET install step selects version 1.x of the `Permit` package, which the C# example uses.

### Development

- GitHub Actions compiles the C# example against the Permit SDK.
- The release workflow retries npm downloads and can verify a published version again. See
  [Releases](CONTRIBUTING.md#releases).

## [0.4.0] - 2026-12-21

### Breaking change

**Permit CLI 0.4.0 drops support for Node.js 22. The minimum supported version is now Node.js 24.**
Upgrade Node.js on your machine and in CI before installing this release.

### Added

- `permit env data-migration` copies tenants, users, memberships, resource instances, role
  assignments and relationships between environments in the same project. Use
  `permit env copy --data-migration` to copy policy first. Both commands accept `--project`
  and either `--skip-users` or `--skip-resources`.
- The `lmsapp` template uses course enrollment and department membership to control access.
  List all eight templates offline with `permit env template list`. No API key is required.
- `permit api users list --include-resource-instance-roles` shows the tenant, resource
  instance and role for each assignment.
- `permit test generate e2e` supports RBAC and ABAC in the same run. Use `--snippet-path`
  with `--snippet` to save a Jest, Vitest or pytest test separately from its configuration.

### Changed

- `permit env template apply` and `permit init` apply templates through Permit APIs without
  requiring Terraform. Selecting a template starts the operation immediately. The CLI checks
  for conflicts, skips compatible objects and creates missing objects in dependency order.
- `permit env export` writes standalone HCL for `permitio/permit-io` 1.2.0. It preserves
  role grants, action groups, inheritance and condition set rules. Incomplete pages or
  unresolved references stop the export before the CLI writes the file. Back up existing
  Terraform state and read the [provider upgrade guide][provider-upgrade] before upgrading.
- `permit test run audit` replays each request with its recorded context. Use `--api-url`
  for a different log source and `PERMIT_PDP_API_KEY` for a separate target key. Remote
  endpoints require HTTPS. The command exits with `0` for matching decisions, `1` for
  differences and `2` for no matching logs or an incomplete comparison.

### Upgrade notes

- Remove `--local` from template commands. The hosted `permit policy create ai` command
  has been removed. Use `permit policy create simple` to define a policy interactively.
- Replace `-ua`, `-ra`, `-userId` and `-cols` with `--user-attributes`, `--resource-attributes`,
  `--key` and `--create-column-resources`, respectively. Proxy mapping flags require two
  dashes, as in `--mapping-rules`.
- Migration stops on conflicts by default. Use `--conflict-strategy overwrite` to update
  conflicting records. When copying policy and data together, the strategy applies to both.
  The policy copy finishes before the data conflict check. Migration skips identical records
  and keeps target-only data.
- Template application and migration retain successful writes after a failure. Inspect
  the target environment before retrying.

### Fixed

- `permit --version`, `permit -v` and `permit --help` read the installed CLI’s metadata
  even inside another Node.js project.
- `permit api users list --all` fetches every page. User sync accepts supplied roles without
  a prompt, and unassign succeeds when the API returns an empty HTTP 204 response.
- Environment deletion looks up the supplied environment ID before confirmation or deletion.
  OpenAPI imports with a supplied file can run without a terminal.
- Trino sync writes the requested column resources and groups the applied resources by type.
- `permit pdp check-url` uses the supplied PDP URL. It and `permit pdp stats` report invalid
  responses with a nonzero exit code in single-run mode.
- Generated checks use valid email addresses. Audit replay reads the current PDP decision
  when the deprecated result field defaults to false.
- The simple policy wizard and OpenAPI imports preserve existing grants when adding permissions.
- Browser login times out, offers instructions for headless sessions and reports credential
  storage failures. If the browser cannot open, `permit graph` keeps the HTML file available.
- OpenAPI imports stop on failed policy writes and update generated URL mappings without
  deleting the proxy. The simple policy wizard passes the selected resource to `permit init`.
- Generated authorization checks expand action groups. Audit replay reports incomplete log
  pages as errors, and `permit graph` keeps instances with the same key in separate tenants.
- `permit pdp check` sends user attributes separately from the user key, preserves colons
  in instance keys and reports HTTP errors and invalid decisions.
- `permit opa policy` shows an empty list when no policies match the search.
- `permit env export` no longer lists internal helpers as subcommands.

### Security

- `permit test generate e2e --dry-run` can write local files without creating Permit records.
  Omitting `--dry-run` creates a test tenant and users in the selected environment.
- Application examples and generated tests read `PERMIT_API_KEY` at runtime. Remove
  `--api-key` from `permit test generate code-sample` and set the variable when running tests.
- `permit pdp run` passes credentials to Docker through the subprocess environment and
  omits the key from dry-run output.

### Development

- Use pnpm, Oxlint, Oxfmt, strict TypeScript and Vitest. See the
  [contributor guide](CONTRIBUTING.md#local-development) for local checks.
- GitHub Actions tests Node.js 24 and 26. The release workflow verifies the package
  archive and uses npm trusted publishing. Slack notifications link to release and security runs.

## [0.3.0] - 2026-09-29

### Breaking change

- Retired the EU region. The CLI rejects `--region eu`, `PERMIT_REGION=eu` and saved EU
  sessions before sending any requests. Remove the flag and environment variable, then run
  `permit logout` and `permit login` to reconnect through `api.permit.io`.

### Added

- The `expense-approval-system-policy` template models access to expense approvals.

## [0.2.9] - 2025-11-10

- Added EU endpoints for login and Terraform exports. The US remained the default.
  [Version 0.3.0][0.3.0] later retired the EU region.
- Included the global `admin`, `editor` and `viewer` roles in Terraform exports.
- Added `permit pdp run --tag` to select a PDP container image version.
- Made individual Trino column resources optional with `--create-column-resources`.
- Added the `gateway-api-authorization` template.

## [0.2.8] - 2025-09-16

- Added `permit env apply trino` to build a policy from a Trino schema. Use `--catalog`
  and `--schema` to limit which objects the CLI reads.
- Added the `blog-access` template for role-based access to a blog.
- Fixed `permit pdp check` to send resource attributes under `resource.attributes`.

## [0.2.7] - 2025-06-25

- Fixed `permit env apply openapi` to update existing resource roles with each role’s own
  actions and read relations defined on both paths and individual operations.
- Added the `blogging-platform` and `orm-data-filtering` templates.

## [0.2.5] - 2025-04-24

- Added `permit env apply openapi` to create a policy from a local or remote OpenAPI
  specification with `x-permit-*` extensions.
- Added `permit api create proxy` and `permit api list proxy` to manage URL mappings.
- Added `permit pdp check-url` to check a user’s access to an HTTP method and URL.
- Fixed template lookup so the CLI can find its installed templates from any directory.

## [0.2.3] - 2025-04-23

- Added `--snippet` to `permit test generate e2e` to print a Jest, Vitest or pytest test
  alongside the saved configuration. The default configuration file is `authz-test.json`.

## [0.2.2] - 2025-04-23

- Added `permit test generate code-sample` to print or save Jest, Vitest and pytest tests
  from a configuration file. Removed the `--code-sample` option from `permit test generate e2e`.

## [0.2.1] - 2025-04-22

- Fixed the npm package to include Terraform templates and the SDK examples used by
  `permit init`.

## [0.2.0] - 2025-04-22

- Added `permit init` to guide users through policy setup, user creation, role assignments,
  PDP startup and SDK integration.
- Added `permit policy create ai` to preview a policy from a conversation and apply the
  generated Terraform configuration after approval.

## [0.1.9] - 2025-04-21

- Added `permit policy create simple` to define resources, actions and roles interactively
  or through flags.
- Added `permit gitops env clone` to clone a single environment or the entire project repository.
- Added `permit test generate e2e` to save role-based checks and expected decisions as JSON.
- Fixed audit replay to use resource instance details and display user keys when available.
- Displayed user details after `permit api sync user`.
- Added a warning recommending Node.js 22 or later on older runtimes.

## [0.1.8] - 2025-04-10

- Added `permit test run audit` to replay filtered audit logs against a target PDP and
  report differences and errors.
- Pinned the Permit Node.js SDK to 2.6.1.

## [0.1.7] - 2025-04-10

- Restored compatibility with Permit Node.js SDK 2.6.1 when exporting resource relations.

## [0.1.6] - 2025-04-10

- Replaced an unavailable Permit SDK type import with a local definition in the Terraform
  relation exporter.

## [0.1.5] - 2025-04-10

- Updated the Permit Node.js SDK dependency to `^2.7.4` and adjusted how the Terraform
  exporter imports resource relation types.

## [0.1.4] - 2025-04-10

- Restored the `permit` executable by compiling the CLI to `dist/cli.js`, the entry point
  declared in the npm package.

## [0.1.3] - 2025-04-10

- Added `permit api sync user`, `permit env create` and `permit env delete`. Running `permit`
  displays the current environment. Copying an environment no longer requires a description.
- Added `permit graph` to view relationships in a browser.
- Enabled `permit pdp run` to start a Docker container or preview the command with `--dry-run`.
- Standardized command flags and adopted a typed OpenAPI client.
- The build placed the executable at `dist/source/cli.js`, leaving the `permit` command
  unavailable until [0.1.4].

## [0.1.2] - 2025-03-17

- Added `permit pdp stats` to display PDP statistics and handle an empty list of PDPs.
- Added `permit api users list`, `permit api users assign` and `permit api users unassign`
  to list users and manage role assignments.
- Added `permit env export` to write Terraform HCL.
- Added `permit env template list` and `permit env template apply` to discover and apply
  Terraform templates.

## [0.1.1] - 2025-02-12

- Shipped the first npm package with a working `permit` executable. It included login,
  logout, environment selection and copying, member management, GitHub GitOps setup,
  policy decision point (PDP) commands and Open Policy Agent (OPA) policy inspection.
- Added shared authentication and account signup.

## [0.1.0] - 2025-01-12

- Published the initial `@permitio/cli` package with its manifest, README and license.
  The executable was missing from this package and first shipped in [0.1.1].

[0.5.0]: https://www.npmjs.com/package/@permitio/cli/v/0.5.0
[0.4.1]: https://www.npmjs.com/package/@permitio/cli/v/0.4.1
[0.4.0]: https://www.npmjs.com/package/@permitio/cli/v/0.4.0
[0.3.0]: https://www.npmjs.com/package/@permitio/cli/v/0.3.0
[0.2.9]: https://www.npmjs.com/package/@permitio/cli/v/0.2.9
[0.2.8]: https://www.npmjs.com/package/@permitio/cli/v/0.2.8
[0.2.7]: https://www.npmjs.com/package/@permitio/cli/v/0.2.7
[0.2.5]: https://www.npmjs.com/package/@permitio/cli/v/0.2.5
[0.2.3]: https://www.npmjs.com/package/@permitio/cli/v/0.2.3
[0.2.2]: https://www.npmjs.com/package/@permitio/cli/v/0.2.2
[0.2.1]: https://www.npmjs.com/package/@permitio/cli/v/0.2.1
[0.2.0]: https://www.npmjs.com/package/@permitio/cli/v/0.2.0
[0.1.9]: https://www.npmjs.com/package/@permitio/cli/v/0.1.9
[0.1.8]: https://www.npmjs.com/package/@permitio/cli/v/0.1.8
[0.1.7]: https://www.npmjs.com/package/@permitio/cli/v/0.1.7
[0.1.6]: https://www.npmjs.com/package/@permitio/cli/v/0.1.6
[0.1.5]: https://www.npmjs.com/package/@permitio/cli/v/0.1.5
[0.1.4]: https://www.npmjs.com/package/@permitio/cli/v/0.1.4
[0.1.3]: https://www.npmjs.com/package/@permitio/cli/v/0.1.3
[0.1.2]: https://www.npmjs.com/package/@permitio/cli/v/0.1.2
[0.1.1]: https://www.npmjs.com/package/@permitio/cli/v/0.1.1
[0.1.0]: https://www.npmjs.com/package/@permitio/cli/v/0.1.0
[provider-upgrade]: https://github.com/permitio/terraform-provider-permit-io/blob/v1.1.0/docs/guides/version-1-upgrade.md
