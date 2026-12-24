import type { Messages } from './i18n.tsx';

type Loader = () => Promise<unknown>;

/** Loads the texts of a language; English needs no file, since the texts of the code are English. */
export async function loadMessages(
  language: string,
  ...folders: Readonly<Record<string, Loader>>[]
): Promise<Messages> {
  const files = await Promise.all(
    folders.map((loaders) => {
      const load = Object.entries(loaders).find(([path]) => path.endsWith(`/${language}.json`));
      return load ? (load[1]() as Promise<Messages>) : {};
    }),
  );
  return Object.assign({}, ...files) as Messages;
}

/** Texts of the components that every app shares. */
export const SHARED_LOCALES = import.meta.glob('../locales/*.json', { import: 'default' });
