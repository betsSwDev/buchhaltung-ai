import { useLocal } from "./storage";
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
  record,
}: {
  page: number;
  scope: string;
  record: (text: string) => void;
}) {
  const [state, set] = useLocal<Record<string, string>>("operations", {});
  const key = (i: number) => [page, page === 9 ? "" : scope, i].join("/");
  const change = (k: string, v: string) => set({ ...state, [k]: v });
  const [tasks, save] = useLocal<
    { name: string; date: string; scope: string }[]
  >("tasks", []);
  if (page === 6 && !scope)
    return (
      <article>
        Bitte oben einen Mandanten für die Lohnprüfung auswählen.
      </article>
    );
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
            save([...tasks, { name, date: String(f.get("date")), scope }]);
            record("Aufgabe angelegt · " + name);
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
                change(k, done ? "nein" : "ja");
                record(
                  name +
                    " · " +
                    (done ? "Zurückgesetzt" : label) +
                    (page === 6 ? " · " + hours + " Std." : ""),
                );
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
