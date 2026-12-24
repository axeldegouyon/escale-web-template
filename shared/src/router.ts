import { useSyncExternalStore } from 'react';

/** A place in an app: `#/tickets/42?tab=trace`. */
export interface Route {
  path: string;
  /** Parts of the path. */
  parts: string[];
  query: URLSearchParams;
}

/** Reads the part of an address after its `#`. */
export function parseHash(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?', 2);
  const parts = path.split('/').filter(Boolean).map(decodePart);
  return { path: `/${parts.join('/')}`, parts, query: new URLSearchParams(query) };
}

function decodePart(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

let current: { hash: string; route: Route } | null = null;
function snapshot(): Route {
  const { hash } = location;
  if (current?.hash !== hash) current = { hash, route: parseHash(hash) };
  return current.route;
}
function subscribe(listener: () => void): () => void {
  addEventListener('hashchange', listener);
  return () => removeEventListener('hashchange', listener);
}

/** Follows the address of the page. */
export const useRoute = (): Route => useSyncExternalStore(subscribe, snapshot);

/** Goes to another place. `replace` leaves no trace in the history, for a link that holds a token. */
export function navigate(path: string, options: { replace?: boolean } = {}): void {
  if (options.replace) {
    history.replaceState(null, '', `#${path}`);
    dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = path;
  }
}
