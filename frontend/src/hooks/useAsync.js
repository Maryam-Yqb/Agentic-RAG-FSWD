import { useCallback, useEffect, useState } from "react";

/**
 * Loads data when `deps` change and tracks loading and error state.
 * A reply that arrives after a newer request has started is ignored.
 */
export default function useAsync(load, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: "" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let stale = false;
    setState((s) => ({ ...s, loading: true, error: "" }));
    load().then(
      (data) => !stale && setState({ data, loading: false, error: "" }),
      (e) => !stale && setState({ data: null, loading: false, error: e.message })
    );
    return () => { stale = true; };
  }, [...deps, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
