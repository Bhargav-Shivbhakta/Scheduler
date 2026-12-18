import { useCallback, useEffect, useRef, useState } from 'react';
import { toApiError, type ApiError } from '../api/errors';
import { createLatest, createSingleFlight, dataFor } from './latest';

export interface Loaded<T> {
  readonly data: T | undefined;
  readonly error: ApiError | undefined;
  readonly loading: boolean;
  readonly reload: () => void;
}

/** Loads data once on mount, again on `reload` and whenever `key` changes. Failures become ApiError. */
export function useLoad<T>(load: () => Promise<T>, key?: string): Loaded<T> {
  const [state, setState] = useState<{
    data?: T;
    error?: ApiError;
    loading: boolean;
    key: string | undefined;
  }>({ loading: true, key });
  const loadRef = useRef(load);
  loadRef.current = load;
  const keyRef = useRef(key);
  keyRef.current = key;
  const latest = useRef(createLatest());
  const run = useCallback(() => {
    const ticket = latest.current.next();
    const asked = keyRef.current;
    setState((s) => ({ ...s, loading: true }));
    loadRef
      .current()
      .then(
        (data) =>
          latest.current.isCurrent(ticket) && setState({ data, loading: false, key: asked }),
      )
      .catch(
        (e: unknown) =>
          latest.current.isCurrent(ticket) &&
          setState({ error: toApiError(e), loading: false, key: asked }),
      );
  }, []);
  // A new key (another unit, week or part) loads again; the first run is the mount.
  useEffect(run, [run, key]);
  // Another key's answer is never shown under this key: data and error are kept for the same key only.
  return {
    data: dataFor(state, key),
    error: state.key === key ? state.error : undefined,
    loading: state.loading || state.key !== key,
    reload: run,
  };
}

export interface Action {
  readonly busy: boolean;
  readonly error: ApiError | undefined;
  readonly run: <T>(work: () => Promise<T>) => Promise<T | undefined>;
  readonly clear: () => void;
}

/** Runs one user action at a time; a second tap while busy is ignored. */
export function useAction(): Action {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | undefined>(undefined);
  const flight = useRef(createSingleFlight());
  const run = useCallback(async <T>(work: () => Promise<T>): Promise<T | undefined> => {
    if (!flight.current.start()) return undefined;
    setBusy(true);
    setError(undefined);
    try {
      return await work();
    } catch (e) {
      setError(toApiError(e));
      return undefined;
    } finally {
      flight.current.finish();
      setBusy(false);
    }
  }, []);
  return { busy, error, run, clear: () => setError(undefined) };
}

export function useHashPath(): string {
  const read = () => window.location.hash.replace(/^#/, '') || '/exams';
  const [path, setPath] = useState(read);
  useEffect(() => {
    const on = () => setPath(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}
