/** What the web server tells the apps when they start. */
export interface AppConfig {
  /** Address of the Escale Core. */
  coreUrl: string;
  /**
   * Page of the host app that signs a customer in, then comes back to this app.
   * Without it, a customer comes from the host app only.
   */
  signInUrl: string | null;
  /** System that measures the use of the apps, when there is one. */
  analytics: AnalyticsConfig | null;
}

export interface AnalyticsConfig {
  /** Name of a driver, such as `umami`. */
  driver: string;
  /** Address that receives the views and the events. */
  url: string;
  /** Name of this site there. */
  websiteId: string;
}

/** Reads the configuration, which the container writes from its environment. */
export async function loadConfig(): Promise<AppConfig> {
  const response = await fetch('/config.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`config.json answered ${response.status}`);
  const { coreUrl, signInUrl, analytics } = (await response.json()) as Partial<AppConfig>;
  if (!coreUrl) throw new Error('config.json has no "coreUrl"');
  const isMeasured = analytics?.driver && analytics.driver !== 'none';
  return { coreUrl, signInUrl: signInUrl || null, analytics: isMeasured ? analytics : null };
}
