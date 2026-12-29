import { useState } from "react";
import type { Workspace, useWorkspace } from "./storage";
const people = ["M. Weber", "J. Maas", "A. Klein"];
const links = [
  "Lexware Premium",
  "ADDISON",
  "DATEV",
  "Microsoft 365",
  "Windows Bridge",
  "Banking",
  "Lohnsoftware",
];
export function Operations({
  page,
  scope,
  data,
  send,
}: {
  page: number;
  scope: string;
  data: Workspace;
  send: ReturnType<typeof useWorkspace>["send"];
}) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const state = { ...data.operations, ...draft },
    tasks = data.tasks.filter((t) => t.scope === scope);
  const key = (i: number) => [page, scope, i].join("/");
  const change = (key: string, value: string) => {
    if (key.endsWith("h")) setDraft({ ...draft, [key]: value });
    else void send("operations", { key, value });
  };
  if (
    data.role !== "Admin" &&
    (page === 9 ||
      (page === 6 && data.role !== "Lohn") ||
      data.role === "Lesen")
  )
    return <article>Keine Bearbeitungsrechte.</article>;
  if (!scope) return <article>Bitte oben einen Mandanten auswählen.</article>;
  const items =
    page === 6
      ? people
      : page === 9
        ? links
        : [
            "Steuerbescheid prüfen",
            "Fehlenden Beleg anfordern",
            "Monatsabschluss vorbereiten",
            ...tasks.map((t) => t.name),
          ];
  return (
    <article>
      <h3>
        {page === 6
          ? scope + " · November 2026"
          : page === 9
            ? "Lokale Testverbindungen"
            : "Aufgaben und Wiedervorlagen"}
      </h3>
      {page === 7 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const name = String(f.get("name")).trim();
            if (!name) return;
            void send("tasks", { name, date: String(f.get("date")), scope });

            e.currentTarget.reset();
          }}
        >
          <input name="name" required placeholder="Neue Aufgabe" />
          <input name="date" type="date" aria-label="Fällig am" required />
          <button className="primary">Anlegen</button>
        </form>
      )}
      {items.map((name, i) => {
        const k = key(i),
          done = state[k] === "ja",
          task = tasks[i - 3];
        if (page === 7 && scope && task && task.scope !== scope) return null;
        const label =
          page === 6
            ? "Stunden bestätigen"
            : page === 9
              ? "Testverbindung aktivieren"
              : "Erledigen";
        const hours = state[k + "h"] ?? ["152", "160", "160"][i];
        return (
          <div className="job" key={k}>
            <div>
              <strong>{name}</strong>
              <small>
                {page === 6
                  ? "Vormonat 160 Std. · Differenz " +
                    (Number(hours) - 160) +
                    " Std."
                  : page === 9
                    ? (done ? "Demo verbunden" : "Getrennt") +
                      " · Keine externen Anfragen"
                    : (task?.scope || scope || "Kanzlei") +
                      " · " +
                      new Date(
                        (task?.date ||
                          ["2026-12-29", "2026-12-30", "2027-01-04"][i]) +
                          "T12:00",
                      ).toLocaleDateString("de-DE")}
              </small>
            </div>
            {page === 6 && (
              <label>
                Stunden{" "}
                <input
                  type="number"
                  min="0"
                  max="300"
                  step="0.25"
                  disabled={done}
                  value={hours}
                  onChange={(e) => change(k + "h", e.target.value)}
                />
              </label>
            )}
            <button
              disabled={
                page === 6 &&
                (!hours || +hours < 0 || +hours > 300 || (+hours * 4) % 1 !== 0)
              }
              onClick={() => {
                if (page === 6 && !done) {
                  void send("operations", { key: k + "h", value: hours }).then(
                    (ok) => {
                      if (ok) change(k, "ja");
                    },
                  );
                } else change(k, done ? "nein" : "ja");
              }}
            >
              {done ? (page === 9 ? "Trennen" : "✓ Rückgängig") : label}
            </button>
          </div>
        );
      })}
    </article>
  );
}
