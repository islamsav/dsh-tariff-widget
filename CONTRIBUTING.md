# Contributing

Issues and focused pull requests are welcome. When reporting a bug, include the DeepSeek Harness version, operating system, system time zone, and what you expected to see.

## Development

The plugin has no runtime or development dependencies. Node.js 20 or newer is enough to run the tests:

```sh
git clone https://github.com/islamsav/dsh-tariff-widget.git
cd dsh-tariff-widget
node tests/schedule.test.mjs
```

`npm test` runs the same command.

## Guidelines

- Keep the widget self-contained and offline: no network requests, telemetry, or runtime dependencies.
- Always use the system time zone. Do not add a manual time-zone selector.
- Keep pricing rules and the embedded holiday ranges in the `// <tariff-schedule>` block in `client.js`, and update the tests with them.
- Keep the `EN`, `RU`, and `ZH` dictionaries and all three `locale/*.json` files in sync.
- When changing a package identifier or release version, update `package.json`, the client module id or `PLUGIN_VERSION` in `client.js`, `cordis.patch.yml` if needed, and `CHANGELOG.md` together.
- Use a public package name that does not imitate `@deepseek-ai` or another official identifier.
- Run `node tests/schedule.test.mjs` before opening a pull request.

## Releasing

1. Update the version in `package.json`, `PLUGIN_VERSION` in `client.js`, and `CHANGELOG.md`.
2. Run the tests.
3. Commit the change and create a `vX.Y.Z` tag, for example `git tag -a v2.6.0 -m "v2.6.0"`.
4. Push the branch and tag: `git push origin main --follow-tags`.
