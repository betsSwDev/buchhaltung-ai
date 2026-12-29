import { bearer } from "./login";
import { useEffect, useState, useRef } from "react";
export type Invoice = {
  i: number;
  f: string;
  c: string;
  issue: string;
  cents: number;
  k: string;
  s: string;
  b: boolean;
  revision: number;
};
export type Workspace = {
  role: string;
  manager: boolean;
  rights: string[];
  clients: { id: number; name: string }[];
  rows: Invoice[];
  audit: string[];
  operations: Record<string, string>;
  tasks: { name: string; date: string; scope: string }[];
};
export async function request(path: string, body?: object) {
  const r = await fetch("/api/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: await bearer(),
      "X-A2": "1",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!r.ok)
    throw Error(
      r.status === 403
        ? "Kein Zugriff. Bitte Berechtigungen prüfen."
        : r.status === 409
          ? path === "admin"
            ? "Stand geändert oder Nummer bzw. Name bereits vergeben. Bitte prüfen und neu laden."
            : "Konflikt oder gesperrte Aktion. Bitte neu laden."
          : "API-Fehler " + r.status + ". Daten vor erneutem Versuch prüfen.",
    );
  return r.json();
}
export function useWorkspace() {
  const [data, set] = useState<Workspace>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const pending = useRef(false);
  async function send(path?: string, body?: object) {
    if (pending.current) return false;
    pending.current = true;
    wait(true);
    try {
      if (path) await request(path, body);
      set(await request("workspace"));
      fail("");
      return true;
    } catch (e) {
      fail(e instanceof Error ? e.message : "Verbindung fehlgeschlagen");
      return false;
    } finally {
      pending.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    void send();
  }, []);
  return { data, error, busy, send };
}
