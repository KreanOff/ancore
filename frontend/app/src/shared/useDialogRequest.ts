import { useEffect, useRef, useState } from 'react';
import { errorMessage } from './api';
import { pageRequest } from './page';

export function useDialogRequest<T>(
  api: string,
  csrfToken: string,
  initial: string,
  isValid: (result: T) => boolean,
  invalidMessage: string,
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const target = useRef(initial);

  async function load(url = target.current) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    target.current = url;
    setLoading(true);
    setError('');
    try {
      const result = await pageRequest<T>(api, url, csrfToken, controller.signal);
      if (!isValid(result)) throw new Error(invalidMessage);
      if (!controller.signal.aborted) setData(result);
    } catch (exception) {
      if (!controller.signal.aborted) setError(errorMessage(exception));
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        pending.current = null;
      }
    }
  }
  useEffect(() => {
    void load(initial);
    return () => pending.current?.abort();
  }, [initial]);
  return { data, loading, error, load };
}
