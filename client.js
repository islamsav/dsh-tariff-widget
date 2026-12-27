window.__ModuleLoader__.load({
  id: '@local/deepseek-tariff-widget',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // <tariff-schedule>
    const HOUR_MS = 60 * 60 * 1000;
    const DAY_MS = 24 * HOUR_MS;

    // DeepSeek API pricing: https://api-docs.deepseek.com/quick_start/pricing/
    // Peak windows are 01:00-04:00 and 06:00-10:00 UTC on weekdays, excluding
    // Chinese public holidays. All other hours are off-peak.
    const PEAK_WINDOWS_UTC = [[1, 4], [6, 10]];

    // Inclusive public-holiday periods announced by China's State Council.
    // 2026: https://www.gov.cn/zhengce/content/202511/content_7047090.htm
    // 2027: https://www.gov.cn/zhengce/content/202611/content_7085101.htm
    // Adjusted weekend workdays stay off-peak because DeepSeek's schedule only
    // defines peak windows on Monday-Friday.
    const HOLIDAY_RANGES = [
      ['2026-01-01', '2026-01-03'],
      ['2026-02-15', '2026-02-23'],
      ['2026-04-04', '2026-04-06'],
      ['2026-05-01', '2026-05-05'],
      ['2026-06-19', '2026-06-21'],
      ['2026-09-25', '2026-09-27'],
      ['2026-10-01', '2026-10-07'],
      ['2027-01-01', '2027-01-03'],
      ['2027-02-05', '2027-02-13'],
      ['2027-04-03', '2027-04-05'],
      ['2027-05-01', '2027-05-05'],
      ['2027-06-09', '2027-06-09'],
      ['2027-09-15', '2027-09-15'],
      ['2027-10-01', '2027-10-07'],
    ];

    const HOLIDAYS = new Set();
    for (const [startDate, endDate] of HOLIDAY_RANGES) {
      let cursor = Date.parse(startDate + 'T00:00:00Z');
      const end = Date.parse(endDate + 'T00:00:00Z');
      while (cursor <= end) {
        HOLIDAYS.add(new Date(cursor).toISOString().slice(0, 10));
        cursor += DAY_MS;
      }
    }

    function utcDayStart(ms) {
      const date = new Date(ms);
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    }

    function isPeakTime(instant) {
      const ms = instant instanceof Date ? instant.getTime() : Number(instant);
      if (!Number.isFinite(ms)) throw new TypeError('A finite timestamp is required');

      const date = new Date(ms);
      const weekday = date.getUTCDay();
      if (weekday === 0 || weekday === 6) return false;

      const hour =
        date.getUTCHours() +
        date.getUTCMinutes() / 60 +
        date.getUTCSeconds() / 3600 +
        date.getUTCMilliseconds() / 3600000;
      const inWindow = hour >= 1 && hour < 4 || hour >= 6 && hour < 10;
      if (!inWindow) return false;

      const chinaDate = new Date(ms + 8 * HOUR_MS).toISOString().slice(0, 10);
      return !HOLIDAYS.has(chinaDate);
    }

    function peakWindowsForUtcDay(dayStart) {
      const dateKey = new Date(dayStart).toISOString().slice(0, 10);
      const weekday = new Date(dayStart).getUTCDay();
      if (weekday === 0 || weekday === 6 || HOLIDAYS.has(dateKey)) return [];
      return PEAK_WINDOWS_UTC.map(([fromHour, toHour]) => [
        dayStart + fromHour * HOUR_MS,
        dayStart + toHour * HOUR_MS,
      ]);
    }

    function collectTransitions(now) {
      const events = [];
      const today = utcDayStart(now);
      // A 45-day horizon always crosses at least one peak window, even across
      // the longest Chinese holiday, weekends, and any future year.
      for (let offset = -2; offset <= 45; offset += 1) {
        const windows = peakWindowsForUtcDay(today + offset * DAY_MS);
        for (const [start, end] of windows) {
          events.push({ at: start, type: 'peak' }, { at: end, type: 'cheap' });
        }
      }
      events.sort((left, right) => left.at - right.at);
      return events;
    }

    function tariffState(instant) {
      const now = instant instanceof Date ? instant.getTime() : Number(instant);
      if (!Number.isFinite(now)) throw new TypeError('A finite timestamp is required');

      const isPeak = isPeakTime(now);
      const events = collectTransitions(now);
      const nextPeak = events.find((event) => event.at > now && event.type === 'peak');
      const nextCheap = events.find((event) => event.at > now && event.type === 'cheap');
      if (!nextPeak || !nextCheap) throw new Error('Unable to find the next tariff transition');

      return {
        isPeak,
        nextPeakAt: nextPeak.at,
        nextCheapAt: nextCheap.at,
        nextChangeAt: isPeak ? nextCheap.at : nextPeak.at,
        nextChangeType: isPeak ? 'cheap' : 'peak',
      };
    }

    function formatCountdown(remainingMs, dayUnit) {
      const remaining = Number(remainingMs);
      if (!Number.isFinite(remaining)) throw new TypeError('A finite duration is required');

      const totalSeconds = Math.ceil(Math.max(0, remaining) / 1000);
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor(totalSeconds % 86400 / 3600);
      const minutes = Math.floor(totalSeconds % 3600 / 60);
      const seconds = totalSeconds % 60;
      const pad = (value) => String(value).padStart(2, '0');
      const clock = pad(hours) + ':' + pad(minutes) + ':' + pad(seconds);
      return days > 0 ? days + ' ' + (dayUnit || 'd') + ' ' + clock : clock;
    }

    function offsetMinutesFor(mode, instant) {
      const now = instant instanceof Date ? instant.getTime() : Number(instant);
      if (!Number.isFinite(now)) throw new TypeError('A finite timestamp is required');
      if (mode === 'msk') return 180;
      if (mode === 'utc') return 0;
      if (mode === 'local') return -new Date(now).getTimezoneOffset();
      throw new RangeError('Unknown time zone mode: ' + String(mode));
    }

    function formatUtcOffset(offsetMinutes) {
      const total = Number(offsetMinutes);
      if (!Number.isInteger(total)) throw new TypeError('An integer offset is required');
      const sign = total < 0 ? '-' : '+';
      const absolute = Math.abs(total);
      const hours = Math.floor(absolute / 60);
      const minutes = absolute % 60;
      return 'UTC' + sign + hours + (minutes === 0 ? '' : ':' + String(minutes).padStart(2, '0'));
    }

    function formatZonedClock(instant, offsetMinutes) {
      const now = instant instanceof Date ? instant.getTime() : Number(instant);
      if (!Number.isFinite(now) || !Number.isFinite(Number(offsetMinutes))) {
        throw new TypeError('A finite timestamp and offset are required');
      }
      const zoned = new Date(now + Number(offsetMinutes) * 60 * 1000);
      const pad = (value) => String(value).padStart(2, '0');
      return (
        pad(zoned.getUTCHours()) +
        ':' +
        pad(zoned.getUTCMinutes()) +
        ':' +
        pad(zoned.getUTCSeconds())
      );
    }

    function formatPeakWindows(offsetMinutes) {
      const offset = Number(offsetMinutes);
      if (!Number.isFinite(offset)) throw new TypeError('A finite offset is required');
      const asClock = (minutes) => {
        const normalized = (minutes % 1440 + 1440) % 1440;
        const pad = (value) => String(value).padStart(2, '0');
        return pad(Math.floor(normalized / 60)) + ':' + pad(normalized % 60);
      };
      return PEAK_WINDOWS_UTC
        .map(([fromHour, toHour]) => asClock(fromHour * 60 + offset) + '–' + asClock(toHour * 60 + offset))
        .join(' · ');
    }

    const LANGUAGE_IDS = ['ru', 'zh', 'en'];

    function normalizeLanguageTag(tag) {
      if (typeof tag !== 'string') return null;
      const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
      return LANGUAGE_IDS.includes(primary) ? primary : null;
    }

    function detectSystemLanguage(tags) {
      const candidates = Array.isArray(tags) ? tags : typeof tags === 'string' ? [tags] : [];
      for (const tag of candidates) {
        const language = normalizeLanguageTag(tag);
        if (language) return language;
      }
      return 'en';
    }

    // </tariff-schedule>

    const PLUGIN_VERSION = '2.4.0';
    const DETAILS_ID = 'deepseek-tariff-widget-details';
    const STORAGE_EXPANDED = 'deepseek-tariff-widget:expanded';
    const STORAGE_LANGUAGE = 'deepseek-tariff-widget:language';
    const LANGUAGE_OPTIONS = [
      { id: 'ru', label: 'Русский' },
      { id: 'zh', label: '中文' },
      { id: 'en', label: 'English' },
    ];

    const EN = {
      title: 'Pricing indicator',
      subtitle: 'DeepSeek API · official schedule',
      'status.peak': 'Peak time · ×2',
      'status.cheap': 'Off-peak time · ×0.5',
      'compact.status.peak': 'DeepSeek · peak ×2',
      'compact.status.cheap': 'DeepSeek · off-peak ×0.5',
      'countdown.toCheap': 'Until off-peak time:',
      'countdown.toPeak': 'Until peak time:',
      daysShort: 'd',
      'schedule.label': 'SCHEDULE',
      'schedule.peak': 'Mon–Fri · Peak (×2)',
      'schedule.weekend': 'Sat–Sun — off-peak all day (×0.5)',
      'schedule.weekday': 'Weekdays outside these windows — off-peak (×0.5)',
      'schedule.holidays': 'Chinese public holidays — off-peak (×0.5)',
      'language.label': 'LANGUAGE',
      expand: 'Expand card',
      collapse: 'Collapse to compact mode',
      'aria.label': 'DeepSeek pricing indicator',
    };
    const RU = {
      title: 'Индикатор тарифа',
      subtitle: 'DeepSeek API · официальное расписание',
      'status.peak': 'Дорогое время · ×2',
      'status.cheap': 'Дешёвое время · ×0.5',
      'compact.status.peak': 'DeepSeek · дорогое ×2',
      'compact.status.cheap': 'DeepSeek · дешёвое ×0.5',
      'countdown.toCheap': 'До дешёвого времени:',
      'countdown.toPeak': 'До дорогого времени:',
      daysShort: 'д',
      'schedule.label': 'РАСПИСАНИЕ',
      'schedule.peak': 'Пн–Пт · Дорогое (×2)',
      'schedule.weekend': 'Сб–Вс — Дешёвое время весь день (×0.5)',
      'schedule.weekday': 'В будни вне этих окон — Дешёвое время (×0.5)',
      'schedule.holidays': 'В праздники Китая — Дешёвое время (×0.5)',
      'language.label': 'ЯЗЫК',
      expand: 'Развернуть карточку',
      collapse: 'Свернуть в компактный режим',
      'aria.label': 'Индикатор тарифа DeepSeek',
    };
    const ZH = {
      title: '费率指示器',
      subtitle: 'DeepSeek API · 官方时段',
      'status.peak': '高峰时段 · ×2',
      'status.cheap': '优惠时段 · ×0.5',
      'compact.status.peak': 'DeepSeek · 高峰 ×2',
      'compact.status.cheap': 'DeepSeek · 优惠 ×0.5',
      'countdown.toCheap': '距优惠时段：',
      'countdown.toPeak': '距高峰时段：',
      daysShort: '天',
      'schedule.label': '时段说明',
      'schedule.peak': '周一至周五 · 高峰（×2）',
      'schedule.weekend': '周六、周日 — 全天优惠（×0.5）',
      'schedule.weekday': '工作日上述时段以外 — 优惠（×0.5）',
      'schedule.holidays': '中国法定节假日 — 优惠（×0.5）',
      'language.label': '语言',
      expand: '展开卡片',
      collapse: '收起为紧凑模式',
      'aria.label': 'DeepSeek 费率指示器',
    };

    function translate(language, key) {
      const dictionary = language === 'ru' ? RU : language === 'zh' ? ZH : EN;
      return dictionary[key] ?? EN[key] ?? key;
    }

    function readExpanded() {
      try {
        return window.localStorage.getItem(STORAGE_EXPANDED) !== '0';
      } catch {
        return true;
      }
    }

    function readSystemLanguage() {
      try {
        const navigator = window.navigator;
        const languages =
          navigator && Array.isArray(navigator.languages) && navigator.languages.length
            ? navigator.languages
            : navigator && navigator.language
              ? [navigator.language]
              : [];
        return detectSystemLanguage(languages);
      } catch {
        return 'en';
      }
    }

    function readStoredLanguage() {
      try {
        const stored = window.localStorage.getItem(STORAGE_LANGUAGE);
        return LANGUAGE_IDS.includes(stored) ? stored : null;
      } catch {
        return null;
      }
    }

    function readLanguage() {
      return readStoredLanguage() || readSystemLanguage();
    }

    function writeStored(key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Storage can be unavailable in hardened browsers; the widget still works.
      }
    }

    function Chevron({ expanded }) {
      return h(
        'svg',
        {
          width: 16,
          height: 16,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': true,
          style: { flex: '0 0 auto', color: 'var(--dsw-alias-label-secondary)' },
        },
        h('path', {
          d: expanded ? 'M4 10l4-4 4 4' : 'M4 6l4 4 4-4',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      );
    }

    function ScheduleItem({ accent, children, secondary, emphasized }) {
      return h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'flex-start',
            gap: '9px',
            fontSize: '12.5px',
            lineHeight: 1.45,
          },
        },
        h('span', {
          'aria-hidden': true,
          style: {
            flex: '0 0 auto',
            width: '6px',
            height: '6px',
            marginTop: '6px',
            borderRadius: '50%',
            backgroundColor: accent,
          },
        }),
        h(
          'div',
          { style: { minWidth: 0, flex: '1 1 auto' } },
          h('div', { style: { fontWeight: emphasized ? 600 : 500 } }, children),
          secondary
            ? h(
                'div',
                {
                  style: {
                    marginTop: '1px',
                    fontWeight: 500,
                    fontVariantNumeric: 'tabular-nums',
                    letterSpacing: '0.015em',
                  },
                },
                secondary,
              )
            : null,
        ),
      );
    }

    function LanguageSelect({ language, label, onChange }) {
      return h(
        'span',
        {
          style: {
            position: 'relative',
            display: 'inline-flex',
            alignItems: 'center',
            flex: '0 0 auto',
          },
        },
        h(
          'select',
          {
            'aria-label': label,
            title: label,
            value: language,
            onChange: (event) => onChange(event.target.value),
            style: {
              appearance: 'none',
              WebkitAppearance: 'none',
              boxSizing: 'border-box',
              height: '25px',
              margin: 0,
              padding: '0 23px 0 9px',
              borderRadius: '7px',
              border: '1px solid var(--dsw-alias-border-l1)',
              backgroundColor:
                'color-mix(in srgb, var(--dsw-alias-label-primary) 7%, var(--dsw-alias-bg-layer-1))',
              color: 'var(--dsw-alias-label-primary)',
              fontFamily: 'inherit',
              fontSize: '11px',
              fontWeight: 600,
              lineHeight: 1.2,
              cursor: 'pointer',
              outlineOffset: '2px',
            },
          },
          LANGUAGE_OPTIONS.map((option) =>
            h(
              'option',
              {
                key: option.id,
                value: option.id,
                style: {
                  backgroundColor: 'var(--dsw-alias-bg-layer-1)',
                  color: 'var(--dsw-alias-label-primary)',
                },
              },
              option.label,
            ),
          ),
        ),
        h(
          'svg',
          {
            width: 10,
            height: 10,
            viewBox: '0 0 10 10',
            fill: 'none',
            'aria-hidden': true,
            style: {
              position: 'absolute',
              right: '7px',
              pointerEvents: 'none',
              color: 'var(--dsw-alias-label-secondary)',
            },
          },
          h('path', {
            d: 'M2.5 4L5 6.5L7.5 4',
            stroke: 'currentColor',
            strokeWidth: 1.4,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          }),
        ),
      );
    }

    function TariffWidget() {
      const [now, setNow] = React.useState(() => Date.now());
      const [expanded, setExpanded] = React.useState(readExpanded);
      const [language, setLanguage] = React.useState(readLanguage);

      React.useEffect(() => {
        let timer;
        const tick = () => {
          const current = Date.now();
          setNow(current);
          timer = window.setTimeout(tick, 1000 - (current % 1000) + 20);
        };
        timer = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 20);
        return () => window.clearTimeout(timer);
      }, []);

      React.useEffect(() => {
        const syncWithSystem = () => {
          if (readStoredLanguage() === null) setLanguage(readSystemLanguage());
        };
        window.addEventListener('languagechange', syncWithSystem);
        return () => window.removeEventListener('languagechange', syncWithSystem);
      }, []);

      const state = tariffState(now);
      const isPeak = state.isPeak;
      const tr = (key) => translate(language, key);
      const peakAccent = 'var(--dsw-alias-state-error-primary)';
      const cheapAccent = 'var(--dsw-alias-state-success-primary)';
      const accent = isPeak ? peakAccent : cheapAccent;
      const accentText =
        'color-mix(in srgb, ' + accent + ' 70%, var(--dsw-alias-label-primary))';
      const badgeBg = 'color-mix(in srgb, ' + accent + ' 12%, transparent)';
      const badgeBorder = 'color-mix(in srgb, ' + accent + ' 38%, transparent)';
      const dotHalo = '0 0 0 3px color-mix(in srgb, ' + accent + ' 16%, transparent)';
      const sectionLabel = {
        fontSize: '10.5px',
        fontWeight: 700,
        letterSpacing: '0.09em',
        lineHeight: 1.4,
        color: 'color-mix(in srgb, var(--dsw-alias-label-secondary) 76%, transparent)',
      };
      const statusText = isPeak ? tr('status.peak') : tr('status.cheap');
      const countdownLabel = isPeak ? tr('countdown.toCheap') : tr('countdown.toPeak');
      const countdown = formatCountdown(state.nextChangeAt - now, tr('daysShort'));
      const offset = offsetMinutesFor('local', now);
      const offsetLabel = formatUtcOffset(offset);
      const clock = formatZonedClock(now, offset);
      const peakTimes = formatPeakWindows(offset);
      const toggleExpanded = () => {
        const next = !expanded;
        setExpanded(next);
        writeStored(STORAGE_EXPANDED, next ? '1' : '0');
      };
      const selectLanguage = (id) => {
        if (!LANGUAGE_IDS.includes(id)) return;
        setLanguage(id);
        writeStored(STORAGE_LANGUAGE, id);
      };

      if (!expanded) {
        const compactStatusText = isPeak
          ? tr('compact.status.peak')
          : tr('compact.status.cheap');
        return h(
          'aside',
          {
            'aria-label': tr('aria.label'),
            style: {
              position: 'fixed',
              right: '16px',
              bottom: '16px',
              zIndex: 50,
              boxSizing: 'border-box',
              width: '324px',
              maxWidth: 'calc(100vw - 24px)',
              maxHeight: 'calc(100vh - 24px)',
              overflow: 'hidden',
              padding: '10px 12px 11px 13px',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: '14px',
              border: '1px solid var(--dsw-alias-border-l2)',
              backgroundColor: 'var(--dsw-alias-bg-layer-1)',
              backgroundImage:
                'linear-gradient(180deg, color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent), transparent 150px)',
              boxShadow:
                '0 12px 32px color-mix(in srgb, var(--dsw-alias-bg-base) 72%, transparent)',
              color: 'var(--dsw-alias-label-primary)',
              fontFamily: 'inherit',
              lineHeight: 1.35,
              pointerEvents: 'auto',
            },
          },
          h(
            'button',
            {
              type: 'button',
              'aria-expanded': false,
              'aria-controls': DETAILS_ID,
              title: tr('expand'),
              onClick: toggleExpanded,
              style: {
                appearance: 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                width: '100%',
                margin: 0,
                padding: 0,
                border: 'none',
                borderRadius: '8px',
                background: 'transparent',
                color: 'inherit',
                fontFamily: 'inherit',
                textAlign: 'left',
                cursor: 'pointer',
              },
            },
            h(
              'span',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  width: '100%',
                },
              },
              h(
                'span',
                {
                  role: 'status',
                  'aria-live': 'polite',
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    minWidth: 0,
                    padding: '3px 8px 3px 7px',
                    borderRadius: '8px',
                    border: '1px solid ' + badgeBorder,
                    backgroundColor: badgeBg,
                    color: accentText,
                    fontSize: '12px',
                    fontWeight: 600,
                    lineHeight: 1.25,
                    whiteSpace: 'nowrap',
                  },
                },
                h('span', {
                  'aria-hidden': true,
                  style: {
                    flex: '0 0 auto',
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    backgroundColor: accent,
                  },
                }),
                h('span', null, compactStatusText),
              ),
              h(
                'span',
                {
                  style: {
                    flex: '0 0 auto',
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: '5px',
                    whiteSpace: 'nowrap',
                  },
                },
                h(
                  'span',
                  {
                    style: {
                      fontSize: '12.5px',
                      fontWeight: 500,
                      letterSpacing: '0.02em',
                      fontVariantNumeric: 'tabular-nums',
                    },
                  },
                  clock,
                ),
                h(
                  'span',
                  {
                    style: {
                      fontSize: '10px',
                      fontWeight: 500,
                      color: 'var(--dsw-alias-label-secondary)',
                    },
                  },
                  offsetLabel,
                ),
              ),
            ),
            h(
              'span',
              {
                style: {
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: '8px',
                  width: '100%',
                  fontSize: '14.5px',
                  fontWeight: 700,
                  lineHeight: 1.4,
                },
              },
              h(
                'span',
                {
                  style: {
                    display: 'flex',
                    alignItems: 'baseline',
                    flexWrap: 'wrap',
                    columnGap: '6px',
                    rowGap: 0,
                    minWidth: 0,
                  },
                },
                h('span', null, countdownLabel),
                h(
                  'span',
                  {
                    role: 'timer',
                    style: {
                      fontWeight: 700,
                      letterSpacing: '0.01em',
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                    },
                  },
                  countdown,
                ),
              ),
              h(Chevron, { expanded: false }),
            ),
          ),
        );
      }

      return h(
        'aside',
        {
          'aria-label': tr('aria.label'),
          style: {
            position: 'fixed',
            right: '16px',
            bottom: '16px',
            zIndex: 50,
            boxSizing: 'border-box',
            width: '368px',
            maxWidth: 'calc(100vw - 24px)',
            maxHeight: 'calc(100vh - 24px)',
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            padding: '16px 18px 18px',
            display: 'flex',
            flexDirection: 'column',
            borderRadius: '16px',
            border: '1px solid var(--dsw-alias-border-l2)',
            backgroundColor: 'var(--dsw-alias-bg-layer-1)',
            backgroundImage:
              'linear-gradient(180deg, color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent), transparent 150px)',
            boxShadow:
              '0 12px 32px color-mix(in srgb, var(--dsw-alias-bg-base) 72%, transparent)',
            color: 'var(--dsw-alias-label-primary)',
            fontFamily: 'inherit',
            lineHeight: 1.35,
            pointerEvents: 'auto',
          },
        },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '1px' } },
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                minWidth: 0,
              },
            },
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: '7px',
                  minWidth: 0,
                },
              },
              h(
                'span',
                {
                  style: {
                    fontSize: '18px',
                    fontWeight: 700,
                    letterSpacing: '-0.01em',
                    lineHeight: 1.25,
                  },
                },
                tr('title'),
              ),
              h(
                'span',
                {
                  style: {
                    fontSize: '11px',
                    fontWeight: 600,
                    lineHeight: 1.2,
                    color: 'color-mix(in srgb, var(--dsw-alias-label-secondary) 82%, transparent)',
                    whiteSpace: 'nowrap',
                  },
                },
                'v' + PLUGIN_VERSION,
              ),
            ),
            h(
              LanguageSelect,
              {
                language,
                label: tr('language.label'),
                onChange: selectLanguage,
              },
            ),
          ),
          h(
            'span',
            {
              style: {
                fontSize: '12px',
                lineHeight: 1.45,
                color: 'color-mix(in srgb, var(--dsw-alias-label-secondary) 82%, transparent)',
              },
            },
            tr('subtitle'),
          ),
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              marginTop: '10px',
            },
          },
          h(
            'div',
            {
              role: 'status',
              'aria-live': 'polite',
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                minWidth: 0,
                padding: '4px 10px 4px 9px',
                borderRadius: '8px',
                border: '1px solid ' + badgeBorder,
                backgroundColor: badgeBg,
                color: accentText,
                fontSize: '13px',
                fontWeight: 600,
                lineHeight: 1.25,
                whiteSpace: 'nowrap',
              },
            },
            h('span', {
              'aria-hidden': true,
              style: {
                flex: '0 0 auto',
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: accent,
                boxShadow: dotHalo,
              },
            }),
            h('span', null, statusText),
          ),
          h(
            'div',
            {
              style: {
                flex: '0 0 auto',
                display: 'flex',
                alignItems: 'baseline',
                gap: '5px',
                whiteSpace: 'nowrap',
              },
            },
            h(
              'span',
              {
                style: {
                  fontSize: '13px',
                  fontWeight: 500,
                  letterSpacing: '0.02em',
                  fontVariantNumeric: 'tabular-nums',
                },
              },
              clock,
            ),
            h(
              'span',
              {
                style: {
                  fontSize: '11px',
                  fontWeight: 500,
                  color: 'var(--dsw-alias-label-secondary)',
                },
              },
              offsetLabel,
            ),
          ),
        ),
        h(
          'button',
          {
            type: 'button',
            'aria-expanded': expanded,
            'aria-controls': DETAILS_ID,
            title: expanded ? tr('collapse') : tr('expand'),
            onClick: toggleExpanded,
            style: {
              appearance: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              width: '100%',
              margin: '6px 0 0',
              padding: '3px 0',
              border: 'none',
              borderRadius: '6px',
              background: 'transparent',
              color: 'inherit',
              fontFamily: 'inherit',
              fontSize: '15px',
              fontWeight: 700,
              lineHeight: 1.4,
              textAlign: 'left',
              cursor: 'pointer',
            },
          },
          h(
            'span',
            {
              style: {
                display: 'flex',
                alignItems: 'baseline',
                flexWrap: 'wrap',
                columnGap: '8px',
                rowGap: 0,
                minWidth: 0,
              },
            },
            h('span', null, countdownLabel),
            h(
              'span',
              {
                role: 'timer',
                style: {
                  fontWeight: 700,
                  letterSpacing: '0.01em',
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                },
              },
              countdown,
            ),
          ),
          h(Chevron, { expanded }),
        ),
        expanded
          ? h(
              React.Fragment,
              null,
              h('div', {
                'aria-hidden': true,
                style: {
                  height: '1px',
                  margin: '10px 0 12px',
                  backgroundColor: 'var(--dsw-alias-border-l1)',
                },
              }),
              h(
                'div',
                {
                  id: DETAILS_ID,
                  style: { display: 'flex', flexDirection: 'column', minWidth: 0 },
                },
                h('div', { style: sectionLabel }, tr('schedule.label') + ' · ' + offsetLabel),
                h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      marginTop: '8px',
                    },
                  },
                  h(
                    ScheduleItem,
                    { accent: peakAccent, secondary: peakTimes, emphasized: true },
                    tr('schedule.peak'),
                  ),
                  h(ScheduleItem, { accent: cheapAccent }, tr('schedule.weekend')),
                  h(ScheduleItem, { accent: cheapAccent }, tr('schedule.weekday')),
                  h(ScheduleItem, { accent: cheapAccent }, tr('schedule.holidays')),
                ),
              ),
            )
          : null,
      );
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const Widget = () => h(TariffWidget);
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            {
              name: 'shell.overlay',
              id: 'deepseek-tariff-widget',
              order: 50,
              label: () => translate(readLanguage(), 'aria.label'),
            },
            Widget,
          ),
        );
      },
    };
  },
});
