import { createContext, useContext, useEffect } from 'react';
import { NO_ANALYTICS, pagePattern, type Analytics } from './analytics.ts';

/** Analytics of the app. An app that gives none, such as the admin app, is not measured. */
export const AnalyticsContext = createContext<Analytics>(NO_ANALYTICS);

export const useAnalytics = (): Analytics => useContext(AnalyticsContext);

/** Counts a view each time the page changes. */
export function usePageViews(parts: readonly string[]): void {
  const analytics = useAnalytics();
  const address = parts.join('/');
  useEffect(() => {
    analytics.page(pagePattern(address === '' ? [] : address.split('/')));
  }, [analytics, address]);
}
