# Working on Permit CLI

Use the Node and pnpm versions in `.nvmrc` and `package.json`. See
[local development](CONTRIBUTING.md#local-development) for setup.

- Keep CLI modules under `source/commands` thin. Pastel treats files there as commands.
  Put reusable logic in `source/lib`, UI in `source/components` and API hooks in `source/hooks`.
- Use ESM with `#src/` imports, emitted `.js` extensions and separate type imports.
  Regenerate the API declarations with `pnpm update-types` only when updating the schema.
- Test behavior with Vitest. Mock the keychain, HTTP and subprocess boundaries. Never use a
  real token, change a Permit environment, run a live apply or publish a package in unit tests.
- Run `pnpm exec prek run --all-files` and `pnpm test`. For changes to assets, commands or
  package metadata also run `pnpm pack:local` and check the compiled help.
- Keep security reports private. Follow [the reporting instructions](SECURITY.md).
