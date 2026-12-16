import { useCallback, useEffect, useState } from "react";
import type { RouteId } from "../types";

export const ROUTES: RouteId[] = [
  "dashboard", "skills", "calendar", "inbox", "chat", "voice", "files", "memory", "graph", "settings",
];

function parse(): RouteId {
  const h = window.location.hash.replace(/^#\/?/, "");
  return (ROUTES as string[]).includes(h) ? (h as RouteId) : "dashboard";
}

export function useHashRoute(): [RouteId, (r: RouteId) => void] {
  const [route, setRoute] = useState<RouteId>(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const go = useCallback((r: RouteId) => {
    window.location.hash = "/" + r;
  }, []);
  return [route, go];
}
