import { useEffect, useState } from 'react';

/** The guilyx mark: three waypoints on an open route (see guilyx/branding · brand/logo.md). */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M16 8.5 L8.5 21 L23.5 21"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        opacity="0.45"
      />
      <g fill="currentColor">
        <circle cx="16" cy="8.5" r="2.1" />
        <circle cx="8.5" cy="21" r="2.1" />
        <circle cx="23.5" cy="21" r="2.1" />
      </g>
    </svg>
  );
}

type Theme = 'dark' | 'light';
const THEME_KEY = 'waypoint-air:theme';

function readTheme(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'dark' || t === 'light' ? t : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => readTheme() ?? systemTheme());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#12141b' : '#f6f6f9');
  }, [theme]);

  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      className="icon-btn"
      onClick={() => {
        setTheme(next);
        try {
          localStorage.setItem(THEME_KEY, next);
        } catch {
          // Storage blocked: the choice lasts for this visit only.
        }
      }}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
    >
      {theme === 'dark' ? (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
        </svg>
      )}
    </button>
  );
}

/** Route line: ORIGIN ——✈—— DEST with times. Used by results, review, manage. */
export function RouteLine({
  from,
  to,
  departs,
  arrives,
  dayOffset,
  duration,
  stops = 'Nonstop',
}: {
  from: string;
  to: string;
  departs: string;
  arrives: string;
  dayOffset: number;
  duration: string;
  stops?: string;
}) {
  return (
    <div className="route">
      <div className="route-end" aria-hidden="true">
        <span className="route-time tabular">{departs}</span>
        <span className="route-code">{from}</span>
      </div>
      <div className="route-mid" aria-hidden="true">
        <span className="route-dur">{duration}</span>
        <span className="route-line">
          <span className="route-dot" />
          <span className="route-dash" />
          <span className="route-dot" />
        </span>
        <span className="route-stops">{stops.toLowerCase()}</span>
      </div>
      <div className="route-end route-end-right" aria-hidden="true">
        <span className="route-time tabular">
          {arrives}
          {dayOffset !== 0 && (
            <sup
              className="route-day"
              aria-label={`${dayOffset > 0 ? 'plus' : 'minus'} ${Math.abs(dayOffset)} day`}
            >
              {dayOffset > 0 ? `+${dayOffset}` : dayOffset}
            </sup>
          )}
        </span>
        <span className="route-code">{to}</span>
      </div>
      <span className="sr-only">
        Departs {from} at {departs}, arrives {to} at {arrives}
        {dayOffset ? ` (${dayOffset > 0 ? '+' : ''}${dayOffset} day)` : ''}, {duration}, {stops}.
      </span>
    </div>
  );
}
