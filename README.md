# Permit CLI

<p align="center">
<a href="https://www.permit.io/?utm_source=github&utm_medium=referral&utm_campaign=cli" align="center">
    <picture align="center">
      <source media="(prefers-color-scheme: dark)" srcset="https://github.com/user-attachments/assets/6445b00c-26c3-492a-b8ab-504e45b64d50" height="90">
      <img src="https://github.com/user-attachments/assets/02087b99-1a72-4ffd-a1c3-d97b3c9e5ddb" height="90">
    </picture>
</a>
</p>

[![test](https://github.com/permitio/permit-cli/actions/workflows/ci.yml/badge.svg)](https://github.com/permitio/permit-cli/actions/workflows/ci.yml) [![Join our Slack!](https://img.shields.io/badge/Slack%20Community-4A154B?logo=slack&logoColor=white)](https://io.permit.io/cli-slack) ![Early Stage Development](https://img.shields.io/badge/⚠️_Early_Stage_Development-2B1400) ![Follow us on LinkedIn](https://img.shields.io/badge/LinkedIn-0077B5?style=for-the-badge&logo=linkedin&logoColor=white)

The **Permit CLI** is an open-source command-line tool that empowers developers to manage, test, and automate fine-grained access control across applications.

Designed with developer experience in mind, the CLI makes it easy to integrate **Fine-Grained Authorization (FGA)** and manage, test, and deploy access control logic across various systems, including [OPA](https://github.com/open-policy-agent/opa), [OPAL](https://github.com/permitio/opal), [CEDAR](https://github.com/permitio/cedar-agent), AVP, OpenFGA, and the Permit.io service.

## What You Can Do with Permit CLI

- ⚙️ Create and manage authorization policies in projects and environments
- 🧪 Test and validate access control with audit log replays and end-to-end simulations
- 🚀 Run and interact with Policy Decision Points (PDPs) locally or remotely
- 🏗️ Automate policy operations in CI/CD with IaC and GitOps
- 🔐 Manage users, roles, and permissions directly from your terminal

> :bulb: The CLI is fully open source and is built with Pastel, using TypeScript and a React-style architecture. Contributions welcome!

## Installation

Permit CLI requires [Node.js 24 or later](https://nodejs.org/en/download).

```
npm install -g @permitio/cli
```

## Usage

All the commands in the CLI are available via the `permit` command in the following convention:

```bash
$ permit [command] [options]
```

For example:

```
$ permit pdp check --user user@permit.io --action list --resource transactions
```

---

# Full Command-List

Below is a categorized overview of all available Permit CLI commands:

### [Authentication](#basic-commands-authentication)

- [`permit login`](#permit-login) – Log in to your [Permit.io](https://www.permit.io/) account and authenticate your session.
- [`permit logout`](#permit-logout) – Log out and clear stored credentials.

### [PDP (Policy Decision Point) Operations](#basic-commands-policy-decision-point-pdp-operations)

- [`permit pdp run`](#permit-pdp-run) – Start a Permit PDP container using Docker.
- [`permit pdp check`](#permit-pdp-check) – Perform real-time authorization checks against the PDP.
- [`permit pdp stats`](#permit-pdp-stats) – View performance metrics and audit statistics from your PDP instance.

### [SDLC](#sdlc)

- [Automate environment creation and management](#automate-environment-creation-and-management)

  - [`permit env create`](#permit-env-create) – Create a new environment.
  - [`permit env copy`](#permit-env-copy) – Copy policies between environments.
  - [`permit env data-migration`](#permit-env-data-migration) – Copy data into an existing environment.
  - [`permit env delete`](#permit-env-delete) – Delete an environment.
  - [`permit env member`](#permit-env-member) – Add members to an environment and assign roles.
  - [`permit env select`](#permit-env-select) – Switch active environment context.

- [Terraform and IaC](#terraform-and-iac)
  - [`permit env export`](#permit-env-export)

### [Fine-Grained Authorization Configuration](#fine-grained-authorization-configuration-1)

- [Interactive Policy Wizard](#interactive-policy-wizard)

  - [`permit init`](#permit-init) - Initialize the policy creation wizard.
  - [`permit policy create simple`](#permit-policy-create-simple) - Use a table-style wizard or command-line arguments to define a policy with resources, actions, and roles.

- [Permissions Templates](#template-based-policy-setup)

  - [`permit env template list`](#permit-env-template-list) – List available policy templates to apply.
  - [`permit env template apply`](#permit-env-template-apply) – Apply a policy template to your current environment.

- [API Commands](#api-commands)
  - [`permit api sync user`](#permit-api-sync-user) - Create or update a user with attributes and role assignments.
  - [`permit graph`](#permit-graph) – Save an interactive graph of environment relationships.
  - [`permit api users list`](#permit-api-users-list) - List all users in your Permit.io account.
  - [`permit api users assign`](#permit-api-users-assign) - Assign a role to a user within a specified tenant.
  - [`permit api users unassign`](#permit-api-users-unassign) - Remove a role assignment from a user.
  - [`permit api create proxy`](#permit-api-create-proxy) - Create a new proxy config inside the Permit.io system.
  - [`permit api list proxy`](#permit-api-list-proxy) - List all the proxy configs defined within an environment.

### [Policy Testing](#policy-testing-1)

- [`permit test run audit`](#permit-test-run-audit) – Audit your policy decisions against recent logs.

- [E2E Tests](#execute-e2e-tests)
  - [`permit test generate e2e`](#permit-test-generate-e2e) – Generate end-to-end policy test configurations and (optionally) test data.
  - [`permit test generate code-sample`](#permit-test-generate-code-sample) – Generate a test file.

### [API-First Authorization](#api-first-authorization-1)

- [URL-based Permissions](#url-based-permissions)

  - [`permit pdp check-url`](#permit-pdp-check-url) - Check if a user has permission to access a specific URL. The command verifies URL-based permissions against the PDP using the Permit.io URL authorization API.

- [OpenAPI extensions for policy configuration](#openapi-extensions)

  - [`permit env apply openapi`](#permit-env-apply-openapi) - Apply policy from an OpenAPI spec.
  - [`permit env apply trino`](#permit-env-apply-trino) - Create a full policy schema in Permit by introspecting a Trino cluster's database schema, including catalogs, schemas, tables, and columns.

### [Custom Rego (OPA) and GitOps](#custom-rego-opa-and-gitops-1)

- [Sync policies to Git Repositories](#sync-policies-to-git-repositories)

  - [`permit gitops create github`](#permit-gitops-create-github) - Set up GitOps integration for a Permit environment using a GitHub repository.
  - [`permit gitops env clone`](#permit-gitops-env-clone) - Clone an environment or an entire project from a GitOps repository.

- [Extend Predefined Policies with Custom Rego (Open Policy Agent)](#extend-predefined-policies-with-custom-rego-open-policy-agent)
  - [`permit opa policy`](#permit-opa-policy) - Print policies from a running OPA (Open Policy Agent) instance.

---

# In-Depth Command Overview

## Basic Commands: Authentication

#### `permit login`

Run `permit login` on a desktop to sign in through the browser and choose a workspace,
project and environment. Over SSH or without a local desktop, use `permit login --api-key`
with a key and a working system keychain. Login reports success after saving the key.
If the browser cannot start or the callback times out, retry or supply a key directly
to a command that accepts `--api-key`.

**Arguments (Optional):**

- `--api-key <string>` - store a Permit API key in your workstation keychain instead of running browser authentication
- `--workspace <string>` - predefined workspace key to skip the workspace selection step
- `--region <us>` - specify the Permit region to use (`default: us`). `us` is the only supported region.

**Examples:**

Login with the default region:

```bash
$ permit login
```

**Region Support:**

All Permit.io accounts are served from the US region (`https://api.permit.io`).

The EU region (`eu`) was retired on 2026-09-28. If you previously logged in with `--region eu`, or have `PERMIT_REGION=eu` set, the CLI stops with an error before making any request. To fix it, unset `PERMIT_REGION` and log in again:

```bash
$ unset PERMIT_REGION
$ permit logout
$ permit login
```

---

#### `permit logout`

This command will log you out of your Permit account and remove the stored key from your workspace.

**Example:**

```bash
$ permit logout
```

## Basic Commands: Policy Decision Point (PDP) Operations

This collection of commands aims to improve the experience of working with the PDPs (Permit PDP or Open Policy Agent).

#### `permit pdp run`

Use this command to run a Permit PDP Docker container configured with your [Permit.io](http://permit.io/) account details. The command will start the container in detached mode and display the container ID and name.

**Arguments (Optional):**

- `--api-key <string>` - use a specific API key instead of the stored one
- `--opa <number>` - expose the OPA instance running in the PDP
- `--dry-run` - print the Docker command without executing it

**Examples:**

Run the PDP container

```bash
$ permit pdp run
```

Run the PDP container with OPA exposed on port 8181

```
$ permit pdp run --opa 8181
```

Print the Docker command without running the container:

```
$ permit pdp run --dry-run
```

Run the PDP with a specific API key:

```
$ permit pdp run --api-key your_api_key
```

---

#### `permit pdp check`

Use this command to perform an authorization check against the PDP. The command will take the user, action, and resource (and some other enrichment arguments) as options and return the decision.

**Arguments (Required):**

- `--user <string>` - the user ID to check the authorization for
- `--action <string>` - the action to check the authorization for
- `--resource <string>` - the resource to check the authorization for

**Arguments (Optional):**

- `--tenant <string>` - the tenant to check the authorization for (`default: default`)
- `--pdpurl <string>` selects the PDP. The default is the Permit Cloud PDP.
- `--user-attributes` supplies user attributes, such as `department:sales,level:3`.
- `--resource-attributes` supplies resource attributes, such as `archived:false,region:west`.

**Example:**

```bash
$ permit  pdp check --user eventHandler --action update --resource Widget:dashboard-1-widget
```

---

#### `permit pdp stats`

Use this command to view statistics about your PDP's performance and usage. This is useful for monitoring and debugging your PDP instance.

**Arguments (Optional):**

- `--project-key <string>` - The project key
- `--environment-key <string>` - the environment key
- `--stats-url <string>` - the URL of the PDP service. Default to the cloud PDP
- `--api-key <string>` - the API key for the Permit env, project, or Workspace
- `--top` - run stats in top mode (`default: false`)

**Example:**

```bash
$ permit pdp stats
```

# SDLC

### Automate environment creation and management

Use CLI commands to create, copy, and manage environments

#### `permit env create`

This command creates a new environment in a specified project. This is useful for setting up new environments for development, testing, or production.

**Arguments (Optional):**

- `--api-key <string>` - a Permit API key to authenticate the operation. If not provided, the command will use your stored credentials.
- `--name <string>` - the name of the new environment (will prompt if not provided)
- `--env-key <string>` - the key for the new environment (will be derived from name if not provided)
- `--description <string>` - the description of the new environment
- `--customBranchName` - customizes the GitOps branch name of this environment (default is set to the environment ID)
- `--jwks <string>` - JSON Web Key Set (JWKS) for frontend login, in JSON format
- `--settings <string>` - environment settings in JSON format

**Examples:**

```bash
$ permit env create --api-key permit_key --name "Staging" --description "Staging environment for testing"
```

**You can also create a complex environment with all options:**

```bash
$ permit env create --api-key permit_key --name "Development" --envKey "dev" --description "Dev environment" --customBranchName "dev-branch" --jwks '{"ttl": 3600}' --settings '{"debug": true}'
```

---

#### `permit env copy`

Copy policy to a new or existing environment in the same project. Use a project or
organization API key, either saved or supplied with `--api-key`. With an organization key,
select a project interactively or pass `--project`. Projects and environments accept an
ID, key or unique name.

```bash
permit env copy --from staging --name "QA" --description "Test policies"
permit env copy --from staging --to qa --data-migration
```

Use `--from` for the source. For an existing target, `--to` takes precedence over `--name`
and `--description`. By default the command copies only policies. With `--data-migration`,
it also copies data after the API confirms the policy copy and the target identity.

#### `permit env data-migration`

Copy data between two existing environments in the same project without copying policy.
Use the same credentials and `--project` option as for `permit env copy`. Choose a source
and a target interactively or specify both in scripts.

```bash
permit env data-migration --source staging --target qa
permit env data-migration --source staging --target qa --skip-resources
```

Data includes tenants, users, memberships, resource instances, role assignments and
relationships. The same options apply to `env copy --data-migration`.

- `--skip-users` omits users, memberships and all role assignments.
- `--skip-resources` omits instances, instance grants and relationships.
- Choose at most one skip option. Both modes copy tenants.
- `--conflict-strategy fail` is the default for an existing target, following
  [Permit environment copy](https://docs.permit.io/manage-your-account/creating-environments/).
  Use `--conflict-strategy overwrite` to update conflicting records. With `env copy`, the
  strategy also applies to the policy copy.

The CLI reads paginated data from both environments into memory and checks the target schema
and conflicts before writing data. Resolve any email address shared by different user keys
before migrating, even with `--conflict-strategy overwrite`. The CLI skips identical records
and keeps target-only data.
A failed write blocks records that depend on it. The command reports counts and exits with
an error on partial failure. Review the target before retrying. A completed policy copy
and successful data writes remain in place.

---

#### `permit env delete`

This command deletes an existing environment.

> :blub: Note: **Use with caution: this operation cannot be undone.**

**Arguments (Optional):**

- `--api-key <string>` - a Permit API key to authenticate the operation. If not provided, the command will use your stored credentials.
- `--environment-id <string>` - the ID of the environment to delete (will prompt if not provided)
- `--force <boolean>` - skip confirmation prompts (`default: false`)

**Examples:**

```bash
$ permit env delete --api-key permit_key --environmentId env_456
```

**To force deletion without confirmation:**

```bash
$ permit env delete --api-key permit_key --environmentId env_456 --force
```

> Note: If you've authenticated via Permit’s login, the commands will use your current project context automatically.

---

#### `permit env member`

This command will assign members to an environment with the roles you specify. This is useful for managing the access control of your team members in the [Permit.io](http://permit.io/) environment.

This command can run in the CI after creating a new environment for development or testing to assign the roles to the team members who need to access the environment.

**Arguments (Required):**

- `--api-key <string>` (Required) - a Permit API key in project level or higher to authenticate the operation

**Arguments (Optional - Will prompt if not provided):**

- `--environment <string>` - the environment to assign the roles to
- `--project <string>` - the project to assign the roles to
- `--email <string>` - the email of the member to assign the roles to
- `--role <Owner | Editor | Member>` - the role to assign to the member

**Example:**

```bash
$ permit env member --api-key permit_key --environment staging --project my-project --email gabriel@permit.io --role Owner
```

---

#### `permit env select`

This command lets you select a different active [Permit.io](http://permit.io/) environment. This is useful when you have multiple environments in your account and want to switch between them without logging out and logging in again.

**Arguments (Required):**

- `--api-key <string>` - a Permit API key at the project level or higher to authenticate the operation. If not provided, the command will reauthenticate you in the browser.

**Example:**

```bash
$ permit env select --api-key permit_key
```

### Terraform and IaC

Define and enforce policies programmatically within DevOps pipelines.

#### `permit env export`

Generate Terraform configuration from an environment’s policy. Use your saved environment
credentials or supply `--api-key`. Without `--file`, the CLI prints the HCL in the terminal.

```bash
permit env export --file permit-config.tf
```

The export covers resources, actions, action groups, roles (including default roles),
relations, derived roles, user attributes, condition sets and policy grants. If a request
fails or references cannot be resolved, the CLI stops before writing the file.

A derived role with `no_direct_roles_on_object` is exported with a
`permitio_role_derivation_conditions` resource. The provider sets this for a whole role, so
the CLI also stops if only a single rule of a derived role sets it.

The generated configuration pins the official
[`permitio/permit-io` provider](https://registry.terraform.io/providers/permitio/permit-io/1.2.0/docs)
to `1.2.0` and declares a sensitive `PERMIT_API_KEY` input variable. Export does not run
Terraform, create state or modify the environment. Before using an export with existing
state, back up the state, read the [provider upgrade guide][provider-upgrade] and inspect
the Terraform plan. Export does not import existing objects into state.

[provider-upgrade]: https://github.com/permitio/terraform-provider-permit-io/blob/v1.1.0/docs/guides/version-1-upgrade.md

## Fine-Grained Authorization Configuration

### `permit env apply openapi`

Apply the resources, actions, roles and relations declared by `x-permit-*` extensions.
Existing grants remain in place. When the spec generates URL mappings, the CLI creates
the `openapi` proxy without credentials or updates its generated rules in one request.
Updates remove obsolete routes and preserve existing credentials. The CLI refuses to
change the proxy’s origin or update a proxy with the same key and a different name.
Review new destinations and configure any required credentials in Permit. If a request
fails, check earlier changes before retrying.

#### Options

- `--api-key <string>` (Optional) - API key for Permit authentication
- `--spec-file <string>` (Optional) - Path to the OpenAPI file to read from. It could be a local path or an HTTP endpoint.

#### Example

```bash
# Run with spec file locally:
$ permit env apply openapi --spec-file ./api-spec.json

# Use an environment API key
permit env apply openapi --api-key "$PERMIT_API_KEY" --spec-file ./api-spec.json
```

#### OpenAPI Extensions

Use `x-permit-*` extensions to map OpenAPI paths and operations to Permit policies.

##### Path or Endpoint Level Extensions

- `x-permit-resource` - The resource name to map the path to. This field is **REQUIRED** for a path to be mapped.

##### Operation Level Extensions (HTTP Method Level)

- `x-permit-action` - Name of an action to map the HTTP method to. If not provided, the HTTP method name (get, post, etc.) will be used as the action.
- `x-permit-role` - Name of a top-level role that is ALLOWED for this particular operation.
- `x-permit-resource-role` - Name of a resource-level role that is ALLOWED for this particular operation.
- `x-permit-relation` - A JSON object defining a relation between resources.
- `x-permit-derived-role` - A JSON object defining role derivation rules.

#### Example OpenAPI Spec with Permit Extensions

```yaml
openapi: 3.0.3
info:
  title: 'Blog API with Permit Extensions'
  version: '1.0.0'
paths:
  /posts:
    x-permit-resource: blog_post
    get:
      summary: List all posts
      x-permit-action: list
      x-permit-role: viewer
      # ...
    post:
      summary: Create a new post
      x-permit-action: create
      x-permit-role: editor
      x-permit-resource-role: post_creator
      # ...
  /posts/{postId}:
    x-permit-resource: blog_post
    get:
      summary: Get a post by ID
      x-permit-action: read
      x-permit-role: viewer
      # ...
    put:
      summary: Update a post
      x-permit-action: update
      x-permit-role: editor
      # ...
    delete:
      summary: Delete a post
      x-permit-action: delete
      x-permit-role: admin
      # ...
  /posts/{postId}/comments:
    x-permit-resource: blog_comment
    get:
      summary: Get comments for a post
      x-permit-action: list
      x-permit-role: viewer
      x-permit-relation:
        subject_resource: blog_post
        object_resource: blog_comment
        key: belongs_to_post
        name: Belongs To Post
      # ...
    post:
      summary: Add a comment to a post
      x-permit-action: create
      x-permit-role: commenter
      x-permit-derived-role:
        relation: belongs_to_post
        base_role: viewer
        derived_role: commenter
      # ...
```

Check this repo for a good [example](https://github.com/daveads/openapispec)

#### Complex Extension Objects

For the more complex extensions that accept objects instead of strings, here's the expected structure:

##### `x-permit-relation` Object Structure

```json
{
  "subject_resource": "string", // Required: The source resource in the relation
  "object_resource": "string", // Required: The target resource in the relation
  "key": "string", // Optional: Unique identifier for the relation (generated if not provided)
  "name": "string" // Optional: Human-readable name (generated if not provided)
}
```

##### `x-permit-derived-role` Object Structure

```json
{
  "relation": "string", // Defaults to the parent relation
  "base_role": "string", // Required: The role that grants the derived role
  "derived_role": "string", // Required: The role to be derived
  "resource": "string" // Defaults to the resource declared on the path
}
```

---

### `env apply trino`

This command introspects a Trino cluster and creates a full Permit policy schema by mapping catalogs, schemas, tables, views, materialized views, columns, functions, and procedures to Permit resources and actions. It is designed to work with any Trino-connected database (e.g., PostgreSQL, MySQL) and uses a robust passthrough strategy to discover all relevant objects.

**Arguments (Required):**

- `--url <string>` - Trino cluster URL (e.g., http://localhost:8080)
- `--user <string>` - Trino username

**Arguments (Optional):**

- `--api-key <string>` - API key for Permit authentication
- `--password <string>` - Trino password or authentication token
- `--catalog <string>` - Restrict to a specific catalog
- `--schema <string>` - Restrict to a specific schema

**Examples:**

Connect to Trino and sync all schemas:

```bash
permit env apply trino --url http://localhost:8080 --user admin
```

Sync with authentication and a specific catalog:

```bash
permit env apply trino --url http://localhost:8080 --user admin --password secret --catalog postgresql
```

Sync a specific schema with API key:

```bash
permit env apply trino --url http://localhost:8080 --user admin --api-key permit_key --catalog postgresql --schema public
```

#### Resource Mapping

- **Catalogs** → `trino-catalog-<catalog>` (e.g., `trino-catalog-postgresql`)
- **Schemas** → `trino-schema-<catalog>-<schema>`
- **Tables** → `trino-table-<catalog>-<schema>-<table>`
- **Views** → `trino-view-<catalog>-<schema>-<view>`
- **Materialized Views** → `trino-materialized_view-<catalog>-<schema>-<mv>`
- **Columns** → `trino-column-<catalog>-<schema>-<table>-<column>`
- **Functions** → `trino-function-<catalog>-<schema>-<function>`
- **Procedures** → `trino-procedure-<catalog>-<schema>-<procedure>`
- **System Resource** → `trino_sys` (Trino System resource for system-wide actions)

Each table resource includes its columns as attributes with mapped data types:

- `varchar`, `text` → `string`
- `integer`, `bigint`, `decimal` → `number`
- `boolean` → `bool`
- `timestamp`, `date` → `time`
- `json` → `json`
- `array` → `array`

#### Actions

- **Catalog actions:** `AccessCatalog`, `CreateCatalog`, `DropCatalog`, `FilterCatalogs`
- **Schema actions:** `CreateSchema`, `DropSchema`, `RenameSchema`, `SetSchemaAuthorization`, `ShowSchemas`, `FilterSchemas`, `ShowCreateSchema`
- **Table/Column actions:** `ShowCreateTable`, `CreateTable`, `DropTable`, `RenameTable`, `SetTableProperties`, `SetTableComment`, `AddColumn`, `AlterColumn`, `DropColumn`, `RenameColumn`, `SelectFromColumns`, `InsertIntoTable`, `DeleteFromTable`, `TruncateTable`, `UpdateTableColumns`, `ShowTables`, `FilterTables`, `ShowColumns`, `FilterColumns`, `SetTableAuthorization`
- **View actions:** `CreateView`, `RenameView`, `DropView`, `SetViewAuthorization`, `SetViewComment`, `CreateViewWithSelectFromColumns`
- **Materialized View actions:** `CreateMaterializedView`, `RefreshMaterializedView`, `SetMaterializedViewProperties`, `DropMaterializedView`, `RenameMaterializedView`
- **Function actions:** `ShowFunctions`, `FilterFunctions`, `ExecuteFunction`, `CreateFunction`, `DropFunction`, `ShowCreateFunction`, `CreateViewWithExecuteFunction`
- **Procedure actions:** `ExecuteProcedure`, `ExecuteTableProcedure`
- **System actions (on `trino_sys`):**  
  `ImpersonateUser`, `ExecuteQuery`, `ViewQueryOwnedBy`, `FilterViewQueryOwnedBy`, `KillQueryOwnedBy`, `ReadSystemInformation`, `WriteSystemInformation`, `SetSystemSessionProperty`, `GetRowFilters`, `GetColumnMask`

#### Discovery Strategy

- **Tables, Views, Materialized Views:**  
  Detected using a combination of Trino metadata, table comments, `SHOW CREATE TABLE`, and naming conventions.
- **Functions and Procedures:**  
  Discovered using Trino's passthrough feature (`TABLE(catalog.system.query(...))`) to query the underlying database's system tables. **Function and procedure discovery is only supported for PostgreSQL and MySQL (via passthrough); Trino UDFs and other database types are not supported.** For example, `pg_catalog.pg_proc` for PostgreSQL and `information_schema.routines` for MySQL.
- **System/Admin resources:**  
  By default, only user/business data resources are included. System/admin/internal catalogs and schemas are excluded unless explicitly requested.

#### System Resource

A special resource named `Trino System` with key `trino_sys` is always created, representing system-wide Trino actions.

#### Testing

Use the provided Docker Compose setup in `tests/trino/` for end-to-end testing:

```bash
cd tests/trino
docker-compose up -d
permit env apply trino --url http://localhost:8080 --user test
```

---

### `opa`

This collection of commands aims to create new experiences for developers working with Open Policy Agent (OPA) in their projects.

### `opa policy`

This command will print the available policies of an active OPA instance. This is useful when you want to see the policies in your OPA instance without fetching them from the OPA server.

#### Options

- `--server-url <string>` (Optional) - the URL of the OPA server to fetch the policies from (default: `http://localhost:8181`)
- `--api-key <string>` (Optional) - the API key to authenticate the operation

#### Example

```bash
$ permit opa policy --server-url http://localhost:8181 --api-key permit_key_..........
```

---

### `api sync user`

This command will Replace User / Sync User in the system. If the user already exits, it will update the user with the new data. If the user does not exist, it will create a new user with the provided data.

#### options:

- `api_key <string>`(optional) : a Permit API key to authenticate the operation. If not provided, the command will take the one you logged in with.

- `key <string>` : A unique id by which Permit will identify the user for permission checks. If not given in the argument the interactive CLI is open to retrieve the `key`. It has the alias as `user-id`.

- `email <string>`: The email of the user. If synced, will be unique inside the environment.

- `first_name <string>` : First name of the user.
- `last_name <string>` : Last name of the user.
- `attributes <object>` : Arbitrary user attributes that will be used to enforce attribute-based access control policies.
- `roles` : roles of the user. Given in 3 different formats.
  1. Only role the default tenant is assigned.
  2. Both the role and the tenant
  3. The resource Instance along with the role.

### Example

```bash
$ permit api sync user
  --apiKey "YOUR_API_KEY" \
  --key "892179821739812389327" \
  --email "jane@coolcompany.com" \
  --firstName "Jane" \
  --lastName "Doe" \
  --attributes  "age:30" \
  --attributes "location:NY" \
  --roles "admin:stripe-inc" \
  --roles "developer" \
  --roles "project:123#developer"
```

---

### `gitops create github`

This command will configure your Permit environment to use the GitOps flow with GitHub. This is useful when you want to manage your policies in your own Git repository and extend them with custom policy code.

#### Options

- `--key <string>` (Optional) - a Permit API key to authenticate the operation. If not provided, the command will take the one you logged in with.
- `--inactive <boolean>` (Optional) - set the environment to inactive after configuring GitOps (default: `false`)

---

### `gitops env clone`

This clones the environment or the complete project from the active gitops repository.

#### options

- `--api-key <string>` (Optional) - The API key to select the project. The API Key is of the scope `Project`.
- `--dry-run` (Optional) - Instead of executing the code it just displays the command to be executed.
- `--project` (Optional) - Instead of selecting an environment branch to clone it does the standard clone operation.

---

### `api`

This collection of commands provides direct access to Permit.io's API functionality.

### `api users`

This collection of commands helps you manage users in your Permit.io account.

See [`permit api users list`](#permit-api-users-list) for pagination, filters and instance roles.

### `api users assign`

Use this command to assign a user to a specific role in your Permit.io account.

#### Options

- `--api-key <string>` (Optional) - your Permit.io API key
- `--project-id <string>` (Optional) - Permit.io Project ID
- `--env-id <string>` (Optional) - Permit.io Environment ID
- `--user <string>` (Required) - user ID to assign role to
- `--role <string>` (Required) - role key to assign
- `--tenant <string>` (Required) - tenant key for the role assignment

#### Example

```bash
$ permit api users assign --user user@example.com --role admin --tenant default
```

### `api users unassign`

Use this command to remove a role assignment from a user in your Permit.io account.

#### Options

- `--api-key <string>` (Optional) - your Permit.io API key
- `--project-id <string>` (Optional) - Permit.io Project ID
- `--env-id <string>` (Optional) - Permit.io Environment ID
- `--user <string>` (Required) - user ID to unassign role from
- `--role <string>` (Required) - role key to unassign
- `--tenant <string>` (Required) - tenant key for the role unassignment

#### Example

```bash
$ permit api users unassign --user user@example.com --role admin --tenant default
```

---

See [Policy testing](#policy-testing-1) for audit replay and generated authorization checks.

### Interactive Policy Wizard

Define resources, generate test users, and assign roles through a simple step-by-step flow.

#### `permit init`

Initialize the Permit policy wizard, which takes you through all the steps from configuring a policy to enforcing it in the application.

At the end, it prints an application example for Node.js, Python, Java, Go, Ruby, PHP, .NET (C#),
C++ or Erlang. The example checks one permission of the user that you created, and gives no access
if the check is denied or fails.

The generated application example reads `PERMIT_API_KEY` at runtime. Supply the key in the
application environment to keep it out of your terminal output and source code.

**Arguments (Optional):**

- `--api-key <string>`: Use an environment API Key to create and store the policy.

Example:

```
$ permit init --api-key permit_key
```

---

#### `permit policy create simple`

A simple policy table creation wizard with the resources, actions, and roles.
You can provide resources, actions, and roles as arguments or enter them interactively.

**Arguments (Optional):**

- `--api-key <string>` - the Permit API key of the environment.
- `--resources <string[]>` - an array of resources in the format: `key:name@attribute1,attribute2`
  - `key` - resource key
  - `name` - resource display name
  - `@attribute1,attribute2` - a comma-separated list of attributes.
- `--actions <string[]>` - an array of actions in the format: `key:description@attribute1,attribute2`
  - `key` : action key
  - `description` : action description
  - `@attribute1,attribute2`: a comma-separated list of attributes.
- `--roles <string[]>` - array of roles in the format: `role|resource:action|resource:action` or `role|resource`.
  - `role`: role key
  - `resource:action`: the resource and the action to declare the permissions.

```bash
permit policy create simple \
  --resources users:Users@department,role --resources posts:Posts@category \
  --actions create:Create --actions read:Read \
  --roles 'admin|users:create|posts:read' --roles 'editor|posts'
```

### Template-Based Policy Setup

#### `permit env template list`

List the eight bundled templates, including the `lmsapp` example. This command runs
offline without credentials.

```bash
permit env template list
```

#### `permit env template apply`

Apply a template to the selected environment through the Permit APIs. The template
option in `permit init` uses the same workflow. Neither command requires Terraform.

```bash
permit env template apply --template mesa-verde-banking-demo
```

Use `--api-key` for an environment key or use your saved session. Omit `--template`
to choose interactively. Selecting a template starts the operation immediately.

The CLI checks existing policy objects before writing, skips compatible objects and
stops on conflicts. It creates missing objects in dependency order. If a request fails,
the CLI reports where it stopped. Inspect the changes before retrying, since earlier
writes remain in the environment.

#### `permit graph`

Save the environment’s relationship graph to `permit-graph.html` in the current directory.
If the browser cannot open, use the printed path to view the file. The file contains
environment data, so share it only with people who should have access.

### API Commands

Simplifies the usage of Permit’s API, allowing you to perform most API actions directly through the CLI.

#### `permit api sync user`

This command will replace User / Sync User in Permit. If the user already exists, it will update the user with the new data. If the user does not exist, it will create a new user with the provided data.

**Arguments (Optional):**

- `--key <string>` - a unique ID by which Permit will identify the user for permission checks. It has the alias `user-id`.
- `--email <string>`- user email. If synced, it will be unique inside the environment.
- `--first_name <string>` - user first name.
- `--last_name <string>` - user last name.
- `--attributes <object>` - user attributes used to enforce attribute-based access control policies.
- `--roles` - user roles. Can be given in 3 different formats:
  1. The only role the default tenant is assigned.
  2. Both the role and the tenant
  3. The resource Instance along with the role.
- `--api-key <string>`: a Permit API key to authenticate the operation. If not provided, the command will take the one you logged in with.

**Example:**

```bash
$ permit api sync user
  --userid "892179821739812389327" \\
  --email "jane@coolcompany.com" \\
  --firstName "Jane" \\
  --lastName "Doe" \\
  --attributes  "age:30" \\
  --attributes "location:NY" \\
  --roles "admin:stripe-inc" \\
  --roles "developer" \\
  --roles "project:123#developer"
```

---

#### `permit api users list`

List users with an environment key (`--api-key`) or your saved session. Use `--project-id`
and `--env-id` to specify the project and environment. Filter by `--tenant` or `--role`.

```bash
permit api users list --tenant default --role admin --all
permit api users list --include-resource-instance-roles --expand-key --per-page 25
```

- `--page` starts at 1. `--per-page` accepts 1 to 100 users and defaults to 50.
- `--all` (`-a`) fetches every page from page 1.
- `--include-resource-instance-roles` (`-i`) includes the tenant, role and resource instance
  for each instance assignment.
- `--expand-key` shows full keys.

---

#### `permit api users assign`

Assign a user to a specific role in Permit.

**Arguments (Required):**

- `--user <string>` - user ID to assign role to
- `--role <string>` - role key to assign
- `--tenant <string>` - tenant key for the role assignment

**Arguments (Optional):**

- `--api-key <string>` - your Permit API key
- `--project-id <string>` - Permit project ID
- `--env-id <string>` - Permit environment ID

**Example:**

```bash
$ permit api users assign --user user@example.com --role admin --tenant default
```

---

#### `permit api users unassign`

Remove a role assignment from a user in Permit.

**Arguments (Required):**

- `--user <string>` - user ID to unassign the role from
- `--role <string>` - role key to unassign
- `--tenant <string>` - tenant key for the role unassignment

**Arguments (Optional):**

- `--api-key <string>` - your Permit API key
- `--project-id <string>` - Permit project ID
- `--env-id <string>` - Permit environment ID

**Example:**

```bash
$ permit api users unassign --user user@example.com --role admin --tenant default
```

---

#### `permit api create proxy`

Create a new proxy config inside the Permit.io system.

**Arguments (Optional):**

- `--api-Key <string>` - your Permit API key.
- `--secret <string>`- Proxy config secret is set to enable the Permit Proxy to make proxied requests to the backend service.
- `--key <string>` - a unique ID by which Permit will identify the user for permission checks..
- `--name <string>` - The name of the proxy config, for example(e.g., Stripe API).
- `--auth-mechanism <string>` - Authentication mechanism used to inject the secret. One of: Bearer, Basic, Headers. Defaults to Bearer.
- `--mapping-rules` - Mapping rule must start with a valid HTTP method, then a URL, then a resource (e.g. "get|https://api.example.com|users"), then optionally: "|action|priority|{headers}|url_type".

**Mapping rules can also be provided as individual Arguments (Optional - (Ignored if the mapping-rule arguments are present):**

- `--mapping-rule-method <string>` - Must be a valid HTTP method (get|put|post|delete|options|head|patch).
- `--mapping-rule-url <string>` - Must be a valid URL (e.g. https://api.example.com).
- `--mapping-rule-resource <string>` - Resource to match against the request (no leading slash).
- `--mapping-rule-action <string>` - Optional action name for the mapping rule.
- `--mapping-rule-headers <array>` - Optional list of headers, each as "Key:Value".
- `--mapping-rule-priority <integer>` - Optional priority (positive integer) for the mapping rule.
- `--mapping-rule-url-type <string>` - How to interpret the URL: "regex" or "none".

**Examples:**

```bash
$ permit api create proxy
  --api-key "YOUR_API_KEY" \\
  --secret "YOUR_SECRET" \\
  --key "KEY" \\
  --name "jhon" \\
  --auth-mechanism  "Bearer" \\
  --mapping-rules "get|https://api.example.com|users|getUsers|10|{Authorization:Bearer abc,X-Custom:v7}|regex"
```

**Individual mapping rules:**

```bash
$ permit api create proxy
  --api-key "YOUR_API_KEY" \\
  --secret "YOUR_SECRET" \\
  --key "KEY" \\
  --name "jhon" \\
  --auth-mechanism  "Bearer" \\
  --mapping-rule-url https://foo.com \\
  --mapping-rule-method post \\
  --mapping-rule-resource myresource \\
  --mapping-rule-headers "k1:v1" \\
  --mapping-rule-action create \\
  --mapping-rule-priority 10 \\
  --mapping-rule-url-type regex
```

---

#### `permit api list proxy`

List all the proxy configs defined within an environment.

**Arguments (Optional):**

- `--api-key <string>` - your Permit API key
- `--expand-key` - show full key values instead of truncated (`default: false`)
- `--page <number>` - page number for pagination (`default: 1`)
- `--per-page <number>` - number of items per page (`default: 30`)
- `--all` - fetch all pages of users (`default: false`)

**Example:**

```bash
$ permit api list proxy
        --api-key "YOUR_API_KEY" \\
        --expand-key
	--page 2
	--per-page 50
	--all
```

In the example above, we fetch a list of all proxies in the default environment.

## Policy Testing

This collection of commands helps you test and validate your authorization policies.

#### `permit test run audit`

Replay logged authorization requests against a PDP and compare each decision with the
original. Each request retains its recorded tenant, resource and context.

```bash
permit test run audit --time-frame 48 --action read --decision allow
permit test run audit --pdp-url http://localhost:7766 --tenant default --max-logs 100
```

The default source is the Permit API and the default target is `http://localhost:7766`.
Use HTTPS for remote URLs. HTTP is accepted for loopback addresses.

- Set `--api-url` to change the log source. An alternate source requires `--api-key` or
  `PERMIT_API_KEY`. The default source also accepts saved credentials.
- Set `--pdp-url` to change the target. Set `PERMIT_PDP_API_KEY` for a separate target key.
  A local PDP or the Permit Cloud PDP can use the source key. For other remote targets,
  supply a separate key or explicitly pass `--api-key` to use one key at both endpoints.
- `--time-frame` accepts 6 to 72 hours and defaults to 24. `--max-logs` defaults to 1,000.
- Filter by `--source-pdp`, `--users`, `--resources`, `--tenant`, `--action` or
  `--decision` (`allow` or `deny`).

Replay exits with 0 when all decisions match, 1 on differences and 2 when no logs
match or a comparison cannot be completed.

### Execute E2E tests

#### `permit test generate e2e`

Generate policy checks for `RBAC` (the default), `ABAC` or both. Start with `--dry-run`
to read the policy without creating any data in Permit. **Omitting `--dry-run` creates
a test tenant and users in the selected environment.**

```bash
permit test generate e2e --models RBAC ABAC --dry-run --path checks.json
permit test generate e2e --models ABAC --dry-run --snippet vitest --snippet-path policy.test.js
```

Use a saved session or pass `--api-key`. Without `--path`, the CLI prints the result.
With `--snippet jest`, `--snippet vitest` or `--snippet pytest`, the configuration defaults
to `authz-test.json`. Use `--snippet-path` to save the test separately or omit it to print
the test. Set `PERMIT_API_KEY` when running generated tests. Dry runs do not provision the
fixtures needed to run the checks.

ABAC generation supports conjunctions (`allOf`), scalar equality and inequality, numeric
comparisons, `in` lists and simple references between custom user and resource attributes.
Unsupported conditions such as `anyOf`, inherited condition sets and cyclic references
stop generation before the CLI creates a tenant or users.

#### `permit test generate code-sample`

Generate a Jest, Vitest or pytest test from a policy snapshot. Generation works offline.
Set `PERMIT_API_KEY` in the test environment before running the generated test.

```bash
permit test generate code-sample --framework vitest --config-path logb.json --path policy.test.js
```

Choose `jest`, `vitest` or `pytest` with `--framework`. The default snapshot is `authz-test.json`.
Use `--pdp-url` to change the default of `http://localhost:7766`. Omit `--path` to print the sample.

## API-First Authorization

Define and enforce API authorization policies using OpenAPI specifications for a smooth API integration.

### URL-based Permissions

Map API endpoints to policies using simple configurations and FastAPI decorators

#### `permit pdp check-url`

Check if a user has permission to access a specific URL. The command verifies URL-based permissions against the PDP using the Permit.io URL authorization API.

**Arguments (Required):**

- `--user <string>` - the user id to check permissions for (Required)
- `--url <string>` - the URL to check permissions for (Required)

**Arguments (Optional):**

- `--method <string>` - the HTTP method to check permissions for (default: `GET`)
- `--tenant <string>` - the tenant to check permissions for (default: `default`)
- `--user-attributes <string>` - additional user attributes to enrich the authorization check in the format `key1:value1,key2:value2`. Can be specified multiple times.
- `--pdp-url <string>` - the PDP URL to check authorization against (default: Cloud PDP)
- `--api-key <string>` - the API key for the Permit env, project or Workspace

**Examples:**

Basic URL permission check:

```bash
$ permit pdp check-url --user john@example.com --url https://api.example.com/orders
```

Check with specific HTTP method and tenant:

```
$ permit pdp check-url --user john@example.com --url https://api.example.com/orders --method POST --tenant acme-corp
```

Check with user attributes:

```
$ permit pdp check-url --user john@example.com --url https://api.example.com/orders --user-attributes role:admin --user-attributes department:sales
```

Check against local PDP:

```
$ permit pdp check-url --user john@example.com --url https://api.example.com/orders --pdp-url http://localhost:7766
```

### OpenAPI `-x-permit` Extensions for Policy Configuration

Define access control rules directly within OpenAPI specifications.

#### `permit env apply openapi`

Creates a full policy schema in Permit by reading an OpenAPI spec file and using `-x-permit` extensions to define resources, actions, roles, relations, and more. This enables developers to use their OpenAPI schema as a configuration source for their authorization policy.

**Arguments (Optional):**

- `--api-key <string>` - API key for Permit authentication
- `--spec-file <string>` - Path to the OpenAPI file to read from. It could be a local path or an HTTP endpoint.

**Example:**

Run with spec file locally:

```
$ permit env apply openapi --spec-file ./api-spec.json
```

Run with API key:

```
$ permit env apply openapi --key permit_key --spec-file https://raw.githubusercontent.com/daveads/openapispec/main/blog-api.json
```

**OpenAPI Extensions:**

The command uses the following `-x-permit` extensions in your OpenAPI spec to map elements to the Permit policy:

**Path or Endpoint Level Extensions (Required):**

- `x-permit-resource` - The name of the resource to which you want to map the path.

**Operation Level Extensions (HTTP Method Level):**

- `x-permit-action` - Name of an action to map the HTTP method to. If not provided, the HTTP method name (get, post, etc.) will be used as the action.
- `x-permit-role` - Name of a top-level role that is ALLOWED for this particular operation.
- `x-permit-resource-role` - Name of a resource-level role that is ALLOWED for this particular operation.
- `x-permit-relation` - A JSON object defining a relation between resources.
- `x-permit-derived-role` - A JSON object defining role derivation rules.

**Example: OpenAPI Spec with Permit Extensions**

```yaml
openapi: 3.0.3
info:
  title: 'Blog API with Permit Extensions'
  version: '1.0.0'
paths:
  /posts:
    x-permit-resource: blog_post
    get:
      summary: List all posts
      x-permit-action: list
      x-permit-role: viewer
      # ...
    post:
      summary: Create a new post
      x-permit-action: create
      x-permit-role: editor
      x-permit-resource-role: post_creator
      # ...
  /posts/{postId}:
    x-permit-resource: blog_post
    get:
      summary: Get a post by ID
      x-permit-action: read
      x-permit-role: viewer
      # ...
    put:
      summary: Update a post
      x-permit-action: update
      x-permit-role: editor
      # ...
    delete:
      summary: Delete a post
      x-permit-action: delete
      x-permit-role: admin
      # ...
  /posts/{postId}/comments:
    x-permit-resource: blog_comment
    get:
      summary: Get comments for a post
      x-permit-action: list
      x-permit-role: viewer
      x-permit-relation:
        subject_resource: blog_comment
        object_resource: blog_post
        key: belongs_to_post
        name: Belongs To Post
      # ...
    post:
      summary: Add a comment to a post
      x-permit-action: create
      x-permit-role: commenter
      x-permit-derived-role:
        key: post_commenter
        name: Post Commenter
        base_role: viewer
        derived_role: commenter
      # ...
```

Check this repo for a good [example](https://github.com/daveads/openapispec)

#### Complex Extension Objects

For the more complex extensions that accept objects instead of strings, here's the expected structure:

##### `x-permit-relation` Object Structure

```json
{
  "subject_resource": "string", // Required: The source resource in the relation
  "object_resource": "string", // Required: The target resource in the relation
  "key": "string", // Optional: Unique identifier for the relation (generated if not provided)
  "name": "string" // Optional: Human-readable name (generated if not provided)
}
```

##### `x-permit-derived-role` Object Structure

```json
{
  "key": "string", // Optional: Unique identifier for the derived role
  "name": "string", // Optional: Human-readable name for the derived role
  "base_role": "string", // Required: The role that grants the derived role
  "derived_role": "string", // Required: The role to be derived
  "resource": "string" // Optional: The resource that the derived role applies to (defaults to the path's resource)
}
```

---

### `opa`

This collection of commands aims to create new experiences for developers working with Open Policy Agent (OPA) in their projects.

### `opa policy`

This command will print the available policies of an active OPA instance. This is useful when you want to see the policies in your OPA instance without fetching them from the OPA server.

After creating the policy elements based on the `-x-permit` extensions, the command will automatically create URL mappings in Permit. These mappings connect API endpoints to the appropriate resources and actions for runtime authorization checks.

For each endpoint with the required extensions, a mapping rule will be created with:

- URL path from the OpenAPI spec
- HTTP method
- Resource from `x-permit-resource`
- Action from `x-permit-action` or the HTTP method

This enables Permit to perform authorization checks directly against your API endpoints.

**Arguments (Optional)**

- `--api-key <string>` - the API key to authenticate the operation
- `--server-url <string>` - the URL of the OPA server to fetch the policies from (`default: http://localhost:8181`)

**Example:**

```bash
$ permit opa policy --server-url <http://localhost:8181> --api-key permit_key
```

## Development

Use the Node version in `.nvmrc` and the pnpm version in `package.json`.
See [the contributor guide](CONTRIBUTING.md) for setup, checks, API type generation and releases.

## Community

We would love to chat with you about the Permit CLI. [Join our Slack community](https://io.permit.io/cli-slack) to chat about access control, open-source, and authorization.

You can raise questions and request features be added to the roadmap in our [**GitHub discussions**](https://github.com/permitio/permit-cli/discussions) and report issues in [GitHub issues](https://github.com/permitio/permit-cli/issues).

Like our project? Give us a ⭐️

## Contributing to Permit CLI

We would love for you to contribute to this project and help make it even better than it is today! 💎

As a contributor, here are the guidelines we would like you to follow:

- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Question or Problem?](CONTRIBUTING.md#question)
- [Issues and Bugs](CONTRIBUTING.md#issue)
- [Feature Requests](CONTRIBUTING.md#feature)
- [New Commands Guidelines](CONTRIBUTING.md#new-command-guidelines)

## There's more!

- Check out [OPAL](https://github.com/permitio/OPAL) - the best way to manage Open Policy Agent (OPA), Cedar, and OpenFGA in scale.
- Check out [Cedar-Agent](https://github.com/permitio/cedar-agent), the easiest way to deploy & run AWS Cedar.
