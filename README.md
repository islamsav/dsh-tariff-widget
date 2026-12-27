# Tariff widget for DeepSeek Harness

A compact card in the bottom-right corner of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). It shows whether the DeepSeek API currently uses peak or off-peak pricing and counts down to the next change.

![Tariff widget in DeepSeek Harness](docs/preview.png)

**Languages:** English · [Русский](README.ru.md) · [中文](README.zh.md)

## Features

- **Current rate and countdown** — a green "Off-peak ×0.5" or red "Peak ×2" status, a live clock, and the time until the next tariff.
- **Schedule at a glance** — peak hours on weekdays are 01:00–04:00 and 06:00–10:00 UTC, excluding Chinese public holidays; all other hours are off-peak. See the [official DeepSeek pricing rules](https://api-docs.deepseek.com/quick_start/pricing/).
- **Local time** — the clock and schedule use the device's system time zone. No manual time-zone selector is shown.
- **Three UI languages** — Russian, Chinese, and English. The initial language follows the browser/system preferences and can be changed from the dropdown in the card header.
- **Compact mode** — use the chevron to collapse the card, then click the card (or press Enter/Space) to expand it. The chosen mode and language are saved in browser local storage.
- **Private by design** — no network requests, telemetry, or runtime dependencies. The widget works locally from the device clock and bundled Chinese public-holiday periods for 2026–2027. After 2027 it follows the regular weekly schedule.

## Installation

Requires DeepSeek Harness 0.4.x. No build step or extra packages are needed.

1. In DSH, open **Plugins → Add plugin → Install a third-party plugin**.
2. Enter `https://github.com/islamsav/dsh-tariff-widget` and confirm.
3. Enable the plugin if it was added disabled. The card appears in the bottom-right corner of an open session.

To install from a local checkout, enter the full path to the folder containing `package.json` instead of the URL.

## Development

```sh
git clone https://github.com/islamsav/dsh-tariff-widget.git
cd dsh-tariff-widget
node tests/schedule.test.mjs
```

The tests only need Node.js with the built-in `node:test` module. See [CONTRIBUTING.md](CONTRIBUTING.md) for development notes.

## License

[MIT](LICENSE) © 2026 islamsav. DeepSeek and DeepSeek Harness are trademarks of their respective owners. This is an independent community plugin, not an official DeepSeek release.
