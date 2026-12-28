import { useCallback, useEffect, useRef, useState } from 'react';
import { toApiError, type ApiError } from '../api/errors';

export interface Loaded<T> {
  readonly data: T | undefined;
  readonly error: ApiError | undefined;
  readonly loading: boolean;
  readonly reload: () => void;
}

/** Loads data once on mount and again on `reload`. Failures become ApiError. */
export function useLoad<T>(load: () => Promise<T>, key?: string): Loaded<T> {
  const [state, setState] = useState<{ data?: T; error?: ApiError; loading: boolean }>({
    loading: true,
  });
  const loadRef = useRef(load);
  loadRef.current = load;
  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true }));
    loadRef
      .current()
      .then((data) => setState({ data, loading: false }))
      .catch((e: unknown) => setState({ error: toApiError(e), loading: false }));
  }, []);
  // A new key (for example another week) loads again; the first run is the mount.
  useEffect(run, [run, key]);
  return { data: state.data, error: state.error, loading: state.loading, reload: run };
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
  const busyRef = useRef(false);
  const run = useCallback(async <T>(work: () => Promise<T>): Promise<T | undefined> => {
    if (busyRef.current) return undefined;
    busyRef.current = true;
    setBusy(true);
    setError(undefined);
    try {
      return await work();
    } catch (e) {
      setError(toApiError(e));
      return undefined;
    } finally {
      busyRef.current = false;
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
