import { useEffect, useState } from "react";
export function useLocal<T>(key: string, initial: T) {
  const [value, set] = useState(initial);
  const [ready, start] = useState(false);
  const name = "buchhaltung.a2.1." + key;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(name);
      if (raw) set(JSON.parse(raw));
    } catch {
      console.warn("Lokale Daten nicht verfügbar");
    }
    start(true);
  }, [name]);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(name, JSON.stringify(value));
      } catch {
        console.warn("Speichern fehlgeschlagen");
      }
  }, [ready, value, name]);
  return [value, set] as const;
}
