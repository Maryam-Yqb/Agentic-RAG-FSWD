import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import * as api from "../api/client.js";

/** Refreshed on every page change and once a minute. */
export function useNotifications() {
  const { pathname } = useLocation();
  const [items, setItems] = useState([]);

  useEffect(() => {
    let stale = false;
    const load = () => api.getNotifications().then((rows) => !stale && setItems(rows), () => {});
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      stale = true;
      clearInterval(timer);
    };
  }, [pathname]);

  return items;
}
