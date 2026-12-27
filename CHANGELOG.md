# Changelog

## [2.4.0] - 2026-12-27

First public release of the repository.

### Added

- Compact and expanded DeepSeek API tariff card with peak/off-peak status, countdown, schedule, system-local time, and an RU/ZH/EN language selector.
- Chinese public-holiday periods for 2026–2027 and a zero-network, zero-dependency implementation.
- Public bundle metadata under the package name `dsh-tariff-widget`, an MIT license, and user documentation in English, Russian, and Chinese.
- Packaging checks for the manifest, exports, locales, README fallback, license, and icon.

### Changed

- The time zone always follows the device; the manual time-zone selector was removed.
- The client module id and patch reference now match the public package name.
