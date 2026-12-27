import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const clientPath = fileURLToPath(new URL('../client.js', import.meta.url));
const source = readFileSync(clientPath, 'utf8');
const match = source.match(/\/\/ <tariff-schedule>\r?\n([\s\S]*?)\/\/ <\/tariff-schedule>/);
assert.ok(match, 'The embedded tariff schedule block must exist');
const schedule = new Function(
  match[1] +
    '\nreturn { HOLIDAY_RANGES, HOLIDAYS, isPeakTime, tariffState, formatCountdown, ' +
    'offsetMinutesFor, formatUtcOffset, formatZonedClock, formatPeakWindows, ' +
    'LANGUAGE_IDS, normalizeLanguageTag, detectSystemLanguage };',
)();

const at = (iso) => Date.parse(iso);

function readDictionary(name) {
  const pattern = new RegExp('const ' + name + ' = (\\{[\\s\\S]*?\\n    \\});');
  const found = source.match(pattern);
  assert.ok(found, name + ' dictionary must be embedded');
  return new Function('return ' + found[1])();
}

test('weekday peak-window boundaries are exact in UTC', () => {
  assert.equal(schedule.isPeakTime(at('2026-12-28T00:59:59.999Z')), false);
  assert.equal(schedule.isPeakTime(at('2026-12-28T01:00:00.000Z')), true);
  assert.equal(schedule.isPeakTime(at('2026-12-28T03:59:59.999Z')), true);
  assert.equal(schedule.isPeakTime(at('2026-12-28T04:00:00.000Z')), false);
  assert.equal(schedule.isPeakTime(at('2026-12-28T05:59:59.999Z')), false);
  assert.equal(schedule.isPeakTime(at('2026-12-28T06:00:00.000Z')), true);
  assert.equal(schedule.isPeakTime(at('2026-12-28T09:59:59.999Z')), true);
  assert.equal(schedule.isPeakTime(at('2026-12-28T10:00:00.000Z')), false);
});

test('weekends are off-peak at all hours', () => {
  assert.equal(schedule.isPeakTime(at('2026-12-26T02:00:00Z')), false);
  assert.equal(schedule.isPeakTime(at('2026-12-27T08:00:00Z')), false);
  assert.equal(schedule.isPeakTime(at('2027-01-09T09:00:00Z')), false);
});

test('the announced 2026 and 2027 holiday periods are embedded completely', () => {
  for (const [startDate, endDate] of schedule.HOLIDAY_RANGES) {
    let cursor = at(startDate + 'T00:00:00Z');
    const end = at(endDate + 'T00:00:00Z');
    while (cursor <= end) {
      const dateKey = new Date(cursor).toISOString().slice(0, 10);
      assert.ok(schedule.HOLIDAYS.has(dateKey), dateKey + ' should be a holiday');
      cursor += 24 * 60 * 60 * 1000;
    }
  }
  assert.equal(schedule.HOLIDAYS.size, 62);
});

test('Chinese public holidays are off-peak and the next weekday returns to peak', () => {
  const checks = [
    ['2026-01-01T02:00:00Z', false],
    ['2026-01-02T08:00:00Z', false],
    ['2026-01-05T02:00:00Z', true],
    ['2026-02-16T02:00:00Z', false],
    ['2026-02-24T02:00:00Z', true],
    ['2026-04-06T02:00:00Z', false],
    ['2026-05-04T02:00:00Z', false],
    ['2026-06-19T02:00:00Z', false],
    ['2026-09-25T02:00:00Z', false],
    ['2026-10-05T02:00:00Z', false],
    ['2026-10-08T02:00:00Z', true],
    ['2027-01-01T02:00:00Z', false],
    ['2027-01-01T08:00:00Z', false],
    ['2027-01-04T02:00:00Z', true],
    ['2027-02-08T02:00:00Z', false],
    ['2027-02-12T08:00:00Z', false],
    ['2027-02-15T02:00:00Z', true],
    ['2027-04-05T02:00:00Z', false],
    ['2027-04-06T02:00:00Z', true],
    ['2027-05-05T02:00:00Z', false],
    ['2027-05-06T02:00:00Z', true],
    ['2027-06-09T02:00:00Z', false],
    ['2027-06-10T02:00:00Z', true],
    ['2027-09-15T02:00:00Z', false],
    ['2027-09-16T02:00:00Z', true],
    ['2027-10-01T02:00:00Z', false],
    ['2027-10-07T08:00:00Z', false],
    ['2027-10-08T02:00:00Z', true],
  ];
  for (const [iso, expected] of checks) {
    assert.equal(schedule.isPeakTime(at(iso)), expected, iso);
  }
});

test('adjusted weekend workdays remain off-peak', () => {
  for (const iso of [
    '2027-01-31T02:00:00Z',
    '2027-02-14T02:00:00Z',
    '2027-05-08T02:00:00Z',
    '2027-09-26T02:00:00Z',
    '2027-10-09T02:00:00Z',
  ]) {
    assert.equal(schedule.isPeakTime(at(iso)), false, iso);
  }
});

test('a cheap Sunday counts down to Monday peak, then to Monday off-peak', () => {
  const now = at('2026-12-27T08:55:09Z');
  const state = schedule.tariffState(now);
  assert.equal(state.isPeak, false);
  assert.equal(state.nextChangeAt, at('2026-12-28T01:00:00Z'));
  assert.equal(state.nextPeakAt, at('2026-12-28T01:00:00Z'));
  assert.equal(state.nextCheapAt, at('2026-12-28T04:00:00Z'));
  assert.equal(state.nextChangeType, 'peak');
  assert.equal(schedule.formatCountdown(state.nextChangeAt - now, 'д'), '16:04:51');

  const peakNow = at('2026-12-28T02:14:09Z');
  const peak = schedule.tariffState(peakNow);
  assert.equal(peak.isPeak, true);
  assert.equal(peak.nextChangeAt, at('2026-12-28T04:00:00Z'));
  assert.equal(peak.nextCheapAt, at('2026-12-28T04:00:00Z'));
  assert.equal(peak.nextChangeType, 'cheap');
  assert.equal(schedule.formatCountdown(peak.nextChangeAt - peakNow, 'д'), '01:45:51');
});

test('transitions at exact boundaries advance to the following window', () => {
  const start = schedule.tariffState(at('2026-12-28T01:00:00Z'));
  assert.equal(start.isPeak, true);
  assert.equal(start.nextChangeAt, at('2026-12-28T04:00:00Z'));

  const gap = schedule.tariffState(at('2026-12-28T04:00:00Z'));
  assert.equal(gap.isPeak, false);
  assert.equal(gap.nextPeakAt, at('2026-12-28T06:00:00Z'));
  assert.equal(gap.nextChangeAt, at('2026-12-28T06:00:00Z'));

  const secondStart = schedule.tariffState(at('2026-12-28T06:00:00Z'));
  assert.equal(secondStart.isPeak, true);
  assert.equal(secondStart.nextChangeAt, at('2026-12-28T10:00:00Z'));

  const end = schedule.tariffState(at('2026-12-28T10:00:00Z'));
  assert.equal(end.isPeak, false);
  assert.equal(end.nextPeakAt, at('2026-12-29T01:00:00Z'));
});

test('weekend and holiday runs jump directly to the next actual peak', () => {
  const fridayAfterPeak = at('2027-01-08T10:30:00Z');
  const weekend = schedule.tariffState(fridayAfterPeak);
  assert.equal(weekend.isPeak, false);
  assert.equal(weekend.nextPeakAt, at('2027-01-11T01:00:00Z'));
  assert.equal(schedule.formatCountdown(weekend.nextPeakAt - fridayAfterPeak, 'д'), '2 д 14:30:00');

  const newYearsEve = at('2026-12-31T10:30:00Z');
  const holiday = schedule.tariffState(newYearsEve);
  assert.equal(holiday.isPeak, false);
  assert.equal(holiday.nextPeakAt, at('2027-01-04T01:00:00Z'));
  assert.equal(schedule.formatCountdown(holiday.nextPeakAt - newYearsEve, 'д'), '3 д 14:30:00');
});

test('countdown formatting pads fields, rounds up partial seconds, and clamps past targets', () => {
  assert.equal(schedule.formatCountdown(0, 'д'), '00:00:00');
  assert.equal(schedule.formatCountdown(1, 'д'), '00:00:01');
  assert.equal(schedule.formatCountdown(-5000, 'д'), '00:00:00');
  assert.equal(schedule.formatCountdown(1000, 'д'), '00:00:01');
  assert.equal(schedule.formatCountdown(1001, 'д'), '00:00:02');
  assert.equal(schedule.formatCountdown(90061000, 'д'), '1 д 01:01:01');
  assert.equal(schedule.formatCountdown(90061000, 'd'), '1 d 01:01:01');
});

test('the schedule keeps resolving transitions beyond the embedded holiday calendar', () => {
  const now = at('2028-03-06T02:00:00Z');
  const state = schedule.tariffState(now);
  assert.equal(state.isPeak, true);
  assert.equal(state.nextChangeAt, at('2028-03-06T04:00:00Z'));
});

test('the UTC+3 presentation matches the reference screenshot', () => {
  const now = at('2026-12-27T17:14:16Z');
  assert.equal(schedule.offsetMinutesFor('msk', now), 180);
  assert.equal(schedule.formatUtcOffset(180), 'UTC+3');
  assert.equal(schedule.formatZonedClock(now, 180), '20:14:16');
  assert.equal(schedule.formatPeakWindows(180), '04:00–07:00 · 09:00–13:00');
  const state = schedule.tariffState(now);
  assert.equal(state.isPeak, false);
  assert.equal(state.nextChangeAt, at('2026-12-28T01:00:00Z'));
  assert.equal(schedule.formatCountdown(state.nextChangeAt - now, 'д'), '07:45:44');
});

test('time-zone offsets and clocks cover local, MSK, UTC, fractional, and negative zones', () => {
  const now = at('2026-12-27T17:14:16Z');
  assert.equal(schedule.offsetMinutesFor('utc', now), 0);
  assert.equal(schedule.offsetMinutesFor('local', now), -new Date(now).getTimezoneOffset());
  assert.throws(() => schedule.offsetMinutesFor('unknown', now), RangeError);

  assert.equal(schedule.formatUtcOffset(240), 'UTC+4');
  assert.equal(schedule.formatUtcOffset(0), 'UTC+0');
  assert.equal(schedule.formatUtcOffset(330), 'UTC+5:30');
  assert.equal(schedule.formatUtcOffset(-300), 'UTC-5');
  assert.equal(schedule.formatUtcOffset(-210), 'UTC-3:30');
  assert.throws(() => schedule.formatUtcOffset(90.5), TypeError);

  assert.equal(schedule.formatZonedClock(now, 240), '21:14:16');
  assert.equal(schedule.formatZonedClock(now, 0), '17:14:16');
  assert.equal(schedule.formatZonedClock(at('2026-12-27T23:59:59Z'), 180), '02:59:59');
});

test('peak windows rotate into the selected time zone', () => {
  assert.equal(schedule.formatPeakWindows(240), '05:00–08:00 · 10:00–14:00');
  assert.equal(schedule.formatPeakWindows(0), '01:00–04:00 · 06:00–10:00');
  assert.equal(schedule.formatPeakWindows(330), '06:30–09:30 · 11:30–15:30');
  assert.equal(schedule.formatPeakWindows(-300), '20:00–23:00 · 01:00–05:00');
});

test('the time-zone control is removed and the widget always follows the system zone', () => {
  assert.doesNotMatch(source, /SegmentedControl/);
  assert.doesNotMatch(source, /ZONE_OPTIONS|STORAGE_ZONE|readZoneMode|resolveZoneMode/);
  assert.doesNotMatch(source, /timezone\.(label|local|msk|utc|systemHint)/);
  assert.doesNotMatch(source, /'ЧАСОВОЙ ПОЯС'|'TIME ZONE'|'时区'/);

  const widget = source.slice(source.indexOf('function TariffWidget'));
  assert.match(widget, /offsetMinutesFor\('local', now\)/);
  assert.doesNotMatch(widget, /zoneMode|selectZone|setZoneMode/);
  assert.equal(
    schedule.offsetMinutesFor('local', Date.now()),
    -new Date().getTimezoneOffset(),
    'the displayed offset must be the operating system offset',
  );
});

test('system language detection follows supported preferences and falls back to English', () => {
  assert.deepEqual(schedule.LANGUAGE_IDS, ['ru', 'zh', 'en']);
  assert.equal(schedule.normalizeLanguageTag('ru-RU'), 'ru');
  assert.equal(schedule.normalizeLanguageTag('zh-Hans-CN'), 'zh');
  assert.equal(schedule.normalizeLanguageTag('zh_TW'), 'zh');
  assert.equal(schedule.normalizeLanguageTag('EN-gb'), 'en');
  assert.equal(schedule.normalizeLanguageTag('de-DE'), null);
  assert.equal(schedule.normalizeLanguageTag(undefined), null);

  assert.equal(schedule.detectSystemLanguage(['ru-RU', 'en-US']), 'ru');
  assert.equal(schedule.detectSystemLanguage(['zh-CN', 'en-US']), 'zh');
  assert.equal(schedule.detectSystemLanguage(['en-GB']), 'en');
  assert.equal(schedule.detectSystemLanguage(['de-DE', 'ru-RU']), 'ru');
  assert.equal(schedule.detectSystemLanguage(['de-DE', 'fr-FR']), 'en');
  assert.equal(schedule.detectSystemLanguage('zh-Hans'), 'zh');
  assert.equal(schedule.detectSystemLanguage([]), 'en');
  assert.equal(schedule.detectSystemLanguage(undefined), 'en');
});

test('all three widget dictionaries carry the same complete set of labels', () => {
  const dictionaries = {
    en: readDictionary('EN'),
    ru: readDictionary('RU'),
    zh: readDictionary('ZH'),
  };
  const expectedKeys = Object.keys(dictionaries.en).sort();
  assert.ok(expectedKeys.includes('language.label'));
  for (const [language, dictionary] of Object.entries(dictionaries)) {
    assert.deepEqual(Object.keys(dictionary).sort(), expectedKeys, language + ' keys');
    for (const key of expectedKeys) {
      assert.equal(typeof dictionary[key], 'string', language + '.' + key);
      assert.ok(dictionary[key].trim().length > 0, language + '.' + key + ' must not be empty');
    }
  }
  assert.equal(dictionaries.ru['language.label'], 'ЯЗЫК');
  assert.equal(dictionaries.zh['language.label'], '语言');
  assert.equal(dictionaries.en['language.label'], 'LANGUAGE');
});

test('the language picker is a native dropdown instead of a segmented row', () => {
  const picker = source.match(/function LanguageSelect[\s\S]*?\n    }\n\n    function TariffWidget/);
  assert.ok(picker, 'LanguageSelect must exist');
  assert.match(picker[0], /'select'/);
  assert.match(picker[0], /onChange:/);
  assert.match(picker[0], /LANGUAGE_OPTIONS\.map/);
  assert.match(picker[0], /aria-label/);
  const widget = source.slice(source.indexOf('function TariffWidget'));
  assert.doesNotMatch(widget, /options: LANGUAGE_OPTIONS/);
});

test('the package is ready for public distribution and matches its runtime module', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.name, 'dsh-tariff-widget');
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.private, undefined, 'a distributable plugin must not be private');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.icon, './icon.svg');
  assert.equal(pkg.homepage, 'https://github.com/islamsav/dsh-tariff-widget#readme');
  assert.equal(pkg.bugs.url, 'https://github.com/islamsav/dsh-tariff-widget/issues');
  assert.equal(pkg.repository.url, 'git+https://github.com/islamsav/dsh-tariff-widget.git');
  assert.equal(pkg.engines.dsh, '^0.4.0-rc.1');
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml');
  assert.equal(pkg.dsh.client.platform, 'web');
  assert.ok(pkg.keywords.includes('dsh-plugin'));
  assert.equal(pkg.description.includes('http'), false, 'package description must be plain text');

  for (const entry of ['.', './client', './cordis.patch.yml', './locale/*.json', './icon', './package.json']) {
    assert.ok(pkg.exports[entry], 'missing export ' + entry);
  }
  for (const file of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/*.json', 'docs', 'tests', 'icon.svg', 'LICENSE', 'README.md', 'CHANGELOG.md']) {
    assert.ok(pkg.files.includes(file), 'files must include ' + file);
  }

  const escapedName = pkg.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.match(source, new RegExp("window\\.__ModuleLoader__\\.load\\(\\{\\s*id: '" + escapedName + "'"));
  assert.ok(source.includes("const PLUGIN_VERSION = '" + pkg.version + "';"));

  const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8');
  assert.match(patch, new RegExp('^\\s*name:\\s*[\'"]?' + escapedName + '[\'"]?\\s*$', 'm'));
  assert.doesNotMatch(patch, /@local\//);
  assert.ok(statSync(new URL('../icon.svg', import.meta.url)).size <= 256 * 1024);
  assert.match(readFileSync(new URL('../LICENSE', import.meta.url), 'utf8'), /^MIT License\r?\n/);
});

test('all display locales have plain, non-empty metadata and a packaged README fallback', () => {
  const localeDir = new URL('../locale/', import.meta.url);
  const locales = readdirSync(localeDir).filter((name) => name.endsWith('.json')).sort();
  assert.deepEqual(locales, ['en.json', 'ru.json', 'zh.json']);
  for (const locale of locales) {
    const { meta } = JSON.parse(readFileSync(new URL(locale, localeDir), 'utf8'));
    assert.equal(typeof meta.title, 'string', locale + ' meta.title');
    assert.equal(typeof meta.description, 'string', locale + ' meta.description');
    assert.ok(meta.title.trim().length > 0);
    assert.ok(meta.description.trim().length > 0);
    assert.equal(typeof meta.detail, 'undefined', 'README fallback is intentional');
    for (const field of [meta.title, meta.description]) {
      assert.doesNotMatch(field, /https?:\/\/|<[^>]+>|!\[[^\]]*\]\(/, 'metadata must be plain text');
    }
  }
  for (const readme of ['README.md', 'README.ru.md', 'README.zh.md']) {
    const text = readFileSync(new URL('../' + readme, import.meta.url), 'utf8');
    assert.match(text, /^# /, readme + ' must have a title');
    assert.match(text, /docs\/preview\.png/, readme + ' must show the preview');
    assert.match(text, /## Installation|## Установка|## 安装/, readme + ' must explain installation');
  }
});
