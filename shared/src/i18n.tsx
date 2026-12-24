import { createContext, useContext, useMemo, type ReactNode } from 'react';

/** Texts by their English source: a missing one stays in English. */
export type Messages = Readonly<Record<string, string>>;
type Params = Readonly<Record<string, string | number>>;

const EMPTY: Messages = {};

/** Fills the `{name}` marks of a text. */
export function fill(text: string, params: Params = {}): string {
  return text.replaceAll(/\{(\w+)\}/g, (mark, name: string) => String(params[name] ?? mark));
}

/** Translates texts and formats values for one language. */
export class Translator {
  readonly language: string;
  readonly #messages: Messages;

  constructor(language: string, messages: Messages = EMPTY) {
    this.language = language;
    this.#messages = messages;
  }

  readonly t = (text: string, params?: Params): string =>
    fill(this.#messages[text] ?? text, params);

  /** Picks the text of this language among the ones a record holds. */
  readonly pick = (texts: Readonly<Record<string, string>>, fallback = ''): string =>
    texts[this.language] ?? texts['en'] ?? Object.values(texts)[0] ?? fallback;

  readonly date = (value: string | null | undefined): string =>
    value
      ? new Intl.DateTimeFormat(this.language, { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(value),
        )
      : '–';

  /** Formats a day given as `2026-01-31`. */
  readonly day = (value: string): string =>
    new Intl.DateTimeFormat(this.language, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(new Date(value));

  readonly number = (value: number | null | undefined, digits = 0): string =>
    value == null
      ? '–'
      : new Intl.NumberFormat(this.language, { maximumFractionDigits: digits }).format(value);

  /** Formats a share between 0 and 1. */
  readonly percent = (value: number | null | undefined): string =>
    value == null ? '–' : new Intl.NumberFormat(this.language, { style: 'percent' }).format(value);

  /** Formats how long ago something happened. */
  readonly ago = (value: string): string => {
    const seconds = (Date.parse(value) - Date.now()) / 1000;
    const format = new Intl.RelativeTimeFormat(this.language, { numeric: 'auto' });
    const units = [
      ['day', 86_400],
      ['hour', 3_600],
      ['minute', 60],
    ] as const;
    for (const [unit, size] of units) {
      if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
    }
    return format.format(0, 'minute');
  };

  /** Formats a duration given in seconds. */
  readonly duration = (seconds: number | null | undefined): string => {
    if (seconds == null) return '–';
    const [value, unit] =
      seconds >= 172_800
        ? [seconds / 86_400, 'day']
        : seconds >= 3_600
          ? [seconds / 3_600, 'hour']
          : [seconds / 60, 'minute'];
    return new Intl.NumberFormat(this.language, {
      style: 'unit',
      unit: unit as string,
      maximumFractionDigits: 1,
    }).format(value as number);
  };
}

/** Chooses the language: the wanted ones first, among the ones on offer. */
export function chooseLanguage(
  wanted: readonly (string | null | undefined)[],
  offered: readonly string[],
  fallback: string,
): string {
  for (const language of wanted) {
    const short = language?.slice(0, 2).toLowerCase();
    if (short && offered.includes(short)) return short;
  }
  return fallback;
}

const TranslatorContext = createContext(new Translator('en'));

/** Gives a language to the components below. */
export function I18nProvider(props: {
  language: string;
  messages: Messages;
  children: ReactNode;
}): ReactNode {
  const { language, messages, children } = props;
  const translator = useMemo(() => new Translator(language, messages), [language, messages]);
  return <TranslatorContext value={translator}>{children}</TranslatorContext>;
}

export const useI18n = (): Translator => useContext(TranslatorContext);
