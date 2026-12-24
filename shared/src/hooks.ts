import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

export interface Loaded<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  /** Reads it again, and keeps showing the current data meanwhile. */
  reload(): void;
  /** Replaces the data, such as with the answer of a change. */
  set(data: T): void;
}

/** Loads data when the component opens, and again when `key` changes. */
export function useLoad<T>(load: () => Promise<T>, key = ''): Loaded<T> {
  const [state, setState] = useState<{ key: string; data: T | null; error: unknown }>({
    key,
    data: null,
    error: null,
  });
  const [round, setRound] = useState(0);
  const read = useEffectEvent(load);
  useEffect(() => {
    let gone = false;
    read().then(
      (data) => {
        if (!gone) setState({ key, data, error: null });
      },
      (error: unknown) => {
        if (!gone) setState((old) => ({ key, data: old.key === key ? old.data : null, error }));
      },
    );
    return () => {
      gone = true;
    };
  }, [key, round]);
  const isCurrent = state.key === key;
  return {
    data: isCurrent ? state.data : null,
    error: isCurrent ? state.error : null,
    loading: !isCurrent || (state.data === null && state.error === null),
    reload: useCallback(() => setRound((value) => value + 1), []),
    set: useCallback((data: T) => setState({ key, data, error: null }), [key]),
  };
}

export interface Action<Args extends unknown[]> {
  run(...args: Args): Promise<boolean>;
  busy: boolean;
  error: unknown;
  clear(): void;
}

/** Runs a change once at a time, and keeps its error for the screen. */
export function useAction<Args extends unknown[]>(
  action: (...args: Args) => Promise<unknown>,
): Action<Args> {
  const [state, setState] = useState<{ busy: boolean; error: unknown }>({
    busy: false,
    error: null,
  });
  const running = useRef(false);
  return {
    ...state,
    /** Runs the action. The answer tells whether it worked. */
    async run(...args) {
      if (running.current) return false;
      running.current = true;
      setState({ busy: true, error: null });
      try {
        await action(...args);
        setState({ busy: false, error: null });
        return true;
      } catch (error) {
        setState({ busy: false, error });
        return false;
      } finally {
        running.current = false;
      }
    },
    clear: () => setState({ busy: false, error: null }),
  };
}

/** Follows live changes while the component is on the page. */
export function useFollow(
  follow: (onChange: () => void, signal: AbortSignal) => Promise<void>,
  onChange: () => void,
  key: string,
): void {
  const start = useEffectEvent(follow);
  const changed = useEffectEvent(onChange);
  useEffect(() => {
    const stop = new AbortController();
    // Without live updates the page still works, with a reload
    start(() => changed(), stop.signal).catch(() => undefined);
    return () => stop.abort();
  }, [key]);
}
