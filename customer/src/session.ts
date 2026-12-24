import { browserStore, EscaleClient, type Schemas } from '@escale/sdk';
import type { AppConfig } from '../../shared/src/config.ts';

export type Me = Schemas['Me'];

/** Who the app works for: nobody yet, a visitor or a customer. */
export interface Identity {
  client: EscaleClient;
  me: Me | null;
}

/** Opens the client of the customer app, whose session lasts until the tab closes. */
export function openClient(config: AppConfig, onSignedOut: () => void): EscaleClient {
  return new EscaleClient({
    baseUrl: config.coreUrl,
    store: browserStore(() => sessionStorage, 'escale.customer'),
    onSignedOut,
  });
}

/** Reads who is signed in, or null. */
export async function whoIsIn(client: EscaleClient): Promise<Me | null> {
  if (!client.isSignedIn) return null;
  try {
    return await client.call('getMe');
  } catch {
    return null;
  }
}

/** Address of the host app's sign-in page, which comes back to the place the customer wanted. */
export function signInAddress(signInUrl: string, place: string): string {
  const url = new URL(signInUrl);
  url.searchParams.set('return', `${location.origin}/#/sign-in?next=${encodeURIComponent(place)}`);
  return url.href;
}
