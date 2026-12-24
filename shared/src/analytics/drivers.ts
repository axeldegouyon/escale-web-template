import type { AnalyticsConfig } from '../config.ts';
import { NO_ANALYTICS, type Analytics } from './analytics.ts';

/** App that measures: the same pages are in the customer app and in the widget. */
export type MeasuredApp = 'customer' | 'widget';

/** One view or one event, before a driver gives it the shape its system expects. */
interface Measure {
  app: MeasuredApp;
  page: string;
  /** Null for the view of a page. */
  event: string | null;
  data: Record<string, unknown> | null;
  language: string;
}

type Driver = (measure: Measure, config: AnalyticsConfig) => unknown;

/** Gives the body of the request for each system. A new system is a new line here. */
const DRIVERS: Readonly<Record<string, Driver>> = {
  // https://docs.umami.is/docs/api/sending-stats
  umami: ({ app, page, event, data, language }, { websiteId }) => ({
    type: 'event',
    payload: {
      website: websiteId,
      hostname: location.hostname,
      screen: `${screen.width}x${screen.height}`,
      language,
      url: app === 'widget' ? `/widget${page}` : page,
      ...(event ? { name: event } : {}),
      ...(data ? { data } : {}),
    },
  }),
  http: (measure, { websiteId }) => ({ ...measure, websiteId }),
};

/** Creates the analytics the configuration asks for. A mistake there never stops the support. */
export function createAnalytics(config: AnalyticsConfig | null, app: MeasuredApp): Analytics {
  if (!config) return NO_ANALYTICS;
  const { driver: name, url } = config;
  const driver = Object.hasOwn(DRIVERS, name) ? DRIVERS[name] : undefined;
  if (!driver || !url) {
    // eslint-disable-next-line no-console -- for the person who sets the variables
    console.warn(
      driver ? 'The analytics have no address' : `There is no "${name}" analytics driver`,
    );
    return NO_ANALYTICS;
  }
  let page = '/';
  const send = (event: string | null, data: Record<string, unknown> | null): void => {
    const measure = { app, page, event, data, language: navigator.language };
    void fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(driver(measure, config)),
      credentials: 'omit',
      // The last event of a page is sent even when the page closes
      keepalive: true,
    }).catch(() => undefined);
  };
  return {
    page(path) {
      page = path;
      send(null, null);
    },
    event: (event, ...[data]) => send(event, data ?? null),
  };
}
