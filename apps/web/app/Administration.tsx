import { useEffect, useState } from "react";
import {
  Layers,
  ArrowLeft,
  Plus,
  ChevronRight,
  LockKeyhole,
  Check,
  Building2,
  Users,
  ShieldCheck,
} from "lucide-react";
import { request } from "./storage";
import "./admin.css";

type User = {
  actor: string;
  name: string;
  role: string;
  active: boolean;
  clients: number[];
  denied: string[];
  manager: boolean;
};
type Firm = { id: number; name: string; archived: boolean };
type Directory = {
  version: number;
  members: User[];
  clients: Firm[];
  rights: Record<string, string[]>;
};
type Draft = (({ kind: "member" } & User) | ({ kind: "client" } & Firm)) & {
  create: boolean;
};
const userDraft = (u?: User): Draft => ({
  kind: "member",
  create: !u,
  ...(u ?? {
    actor: "",
    role: "Lesen",
    active: true,
    name: "",
    clients: [],
    denied: [],
    manager: false,
  }),
});
const firmDraft = (f?: Firm): Draft => ({
  kind: "client",
  create: !f,
  ...(f ?? { name: "", id: 0, archived: false }),
});
const matches = (q: string, ...parts: (string | number)[]) =>
  parts.join(" ").toLowerCase().includes(q.trim().toLowerCase());
export default function Administration() {
  const [data, set] = useState<Directory>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [tab, show] = useState(0),
    [q, search] = useState(""),
    [filter, limit] = useState(""),
    [d, edit] = useState<Draft>(),
    [term, find] = useState(""),
    [saved, note] = useState("");
  useEffect(() => {
    request("admin")
      .then(set)
      .catch((e) => fail(e.message));
  }, []);
  function open(next?: Draft) {
    edit(next);
    find("");
    note("");
    fail("");
  }
  function selectTab(i: number) {
    show(i);
    search("");
    limit("");
    open();
  }
  async function save() {
    if (!data || !d || busy) return;
    const summary =
      d.kind === "member"
        ? [
            d.actor,
            d.active ? d.role : "Gesperrt",
            d.clients.length + " Mandanten",
            "Schreibrechte: " +
              ((d.active &&
                data.rights[d.role]
                  .filter((x) => !d.denied.includes(x))
                  .join(", ")) ||
                "keine"),
          ].join("\n")
        : "Nr. " +
          d.id +
          (d.archived ? " · Archivieren und Zugriff sperren" : " · Aktiv");
    if (!confirm(d.name + "\n" + summary + "\n\nÄnderungen speichern?")) return;
    wait(true);
    fail("");
    try {
      const result = await request("admin", {
        ...d,
        manager: undefined,
        version: data.version,
      });
      set(result);
      open();
      note(d.name + " gespeichert.");
      search("");
      limit("");
    } catch (e) {
      fail(e instanceof Error ? e.message : "Speichern fehlgeschlagen");
    } finally {
      wait(false);
    }
  }
  const users =
    data?.members.filter(
      (x) =>
        matches(q, x.actor, x.name, x.role) &&
        (!filter ||
          (filter === "Aktiv"
            ? x.active
            : filter === "Gesperrt"
              ? !x.active
              : x.role === filter)),
    ) ?? [];
  const firms =
    data?.clients.filter(
      (x) =>
        matches(q, x.id, x.name) &&
        (!filter || x.archived === (filter === "Archiv")),
    ) ?? [];
  const targets =
    data?.clients.filter((x) => matches(term, x.id, x.name)) ?? [];
  const selected = new Set(d?.kind === "member" ? d.clients : []);
  function batch(ids: number[], on: boolean) {
    if (d?.kind !== "member") return;
    const next = new Set(selected);
    ids.forEach((i) => (on ? next.add(i) : next.delete(i)));
    edit({ ...d, clients: Array.from(next) });
  }
  return (
    <div className="A">
      <nav>
        <div className="logo">
          <Layers />
          <b>buchhaltung.ai</b>
        </div>
        <button disabled={busy} onClick={() => location.reload()}>
          <ArrowLeft /> Zur Kanzlei
        </button>
      </nav>
      <main className="directory">
        <div className="line title">
          <div>
            <h1>Verwaltung</h1>
            <small>Kanzlei · Zugänge und Mandanten</small>
          </div>
          {data && tab < 2 && !d && (
            <button
              className="primary"
              onClick={() => open(tab ? firmDraft() : userDraft())}
            >
              <Plus />
              {tab ? "Mandant anlegen" : "Benutzer hinzufügen"}
            </button>
          )}
        </div>
        {!data && !error && <p>Verzeichnis wird geladen …</p>}
        {data && !d && (
          <div className="switches">
            {[Users, Building2, ShieldCheck].map((Icon, i) => (
              <button
                key={i}
                aria-pressed={tab === i}
                onClick={() => selectTab(i)}
              >
                <Icon />
                {["Benutzer", "Mandanten", "Rollen & Rechte"][i]}{" "}
                {[data.members.length, data.clients.length, ""][i]}
              </button>
            ))}
          </div>
        )}
        {saved && (
          <p role="status">
            <Check /> {saved}
          </p>
        )}
        {error && (
          <p role="alert">
            {error} <button onClick={() => location.reload()}>Neu laden</button>
          </p>
        )}
        {data && !d && tab < 2 && (
          <article>
            <div className="line">
              <input
                type="search"
                aria-label="Verzeichnis durchsuchen"
                placeholder={
                  tab
                    ? "Name oder Mandantennummer"
                    : "Name, Rolle oder Entra-ID"
                }
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <select
                aria-label="Filter"
                value={filter}
                onChange={(e) => limit(e.target.value)}
              >
                <option value="">Alle anzeigen</option>
                {(tab
                  ? ["Aktiv", "Archiv"]
                  : ["Aktiv", "Gesperrt", ...Object.keys(data.rights)]
                ).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <small>{tab ? firms.length : users.length} Treffer</small>
            </div>
            <div className="records">
              {tab
                ? firms.map((f) => (
                    <button key={f.id} onClick={() => open(firmDraft(f))}>
                      <span>Nr. {f.id}</span>
                      <b>{f.name}</b>
                      <small>
                        {
                          data.members.filter((u) => u.clients.includes(f.id))
                            .length
                        }{" "}
                        zugewiesen
                      </small>
                      <em>{f.archived ? "Archiv" : "Aktiv"}</em>
                      <ChevronRight />
                    </button>
                  ))
                : users.map((u) => (
                    <button key={u.actor} onClick={() => open(userDraft(u))}>
                      <span>{u.role}</span>
                      <div>
                        <b>{u.name || "Entra-Konto"}</b>
                        <small>{u.actor}</small>
                      </div>
                      <small>{u.clients.length} Mandanten</small>
                      <em>
                        {u.manager ? (
                          <>
                            <LockKeyhole /> Verwaltung
                          </>
                        ) : u.active ? (
                          "Aktiv"
                        ) : (
                          "Gesperrt"
                        )}
                      </em>
                      <ChevronRight />
                    </button>
                  ))}
            </div>
          </article>
        )}
        {data && !d && tab === 2 && (
          <article>
            <h3>Schreibrechte je Rolle</h3>
            <p>
              Eine Rolle pro Konto. Einzelne Rechte lassen sich im
              Benutzerprofil entziehen. Die Kanzleiverwaltung wird separat
              freigeschaltet.
            </p>
            <div className="matrix">
              <table>
                <thead>
                  <tr>
                    <th>Recht</th>
                    {Object.keys(data.rights).map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rights.Admin.map((r) => (
                    <tr key={r}>
                      <td>{r}</td>
                      {Object.entries(data.rights).map(([role, rights]) => (
                        <td key={role}>
                          {rights.includes(r) ? (
                            <Check aria-label="Erlaubt" />
                          ) : (
                            "–"
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Alle Rollen sehen gemeinsame Aufgaben. Die Rolle Lohn sieht keine
              Belege. Zugriff gilt nur für zugewiesene aktive Mandanten.
            </p>
          </article>
        )}
        {data && d && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <fieldset disabled={busy || (d.kind === "member" && d.manager)}>
              <article>
                <h3>
                  {d.kind === "member" ? "Benutzerprofil" : "Mandantenstamm"}
                </h3>
                <label>
                  Anzeigename
                  <input
                    required
                    maxLength={100}
                    pattern="[^/]+"
                    value={d.name}
                    onChange={(e) => edit({ ...d, name: e.target.value })}
                  />
                </label>
                {d.kind === "member" ? (
                  <>
                    <label>
                      Entra-Objekt-ID
                      <input
                        required
                        disabled={!d.create}
                        pattern="[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}"
                        value={d.actor}
                        onChange={(e) =>
                          edit({ ...d, actor: e.target.value.trim() })
                        }
                      />
                    </label>
                    <small>
                      Bestehendes Microsoft-Konto der Kanzlei. Die Zuordnung
                      gilt nur für Buchhaltung.ai.
                    </small>
                    <div className="line">
                      <select
                        aria-label="Rolle"
                        value={d.role}
                        onChange={(e) =>
                          edit({ ...d, role: e.target.value, denied: [] })
                        }
                      >
                        {Object.keys(data.rights).map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                      <label>
                        <input
                          type="checkbox"
                          checked={d.active}
                          onChange={(e) =>
                            edit({ ...d, active: e.target.checked })
                          }
                        />{" "}
                        Zugang aktiv
                      </label>
                    </div>
                    <h3>Schreibrechte</h3>
                    {data.rights[d.role].map((x) => (
                      <label key={x}>
                        <input
                          type="checkbox"
                          checked={!d.denied.includes(x)}
                          onChange={(e) =>
                            edit({
                              ...d,
                              denied: e.target.checked
                                ? d.denied.filter((v) => v !== x)
                                : [...d.denied, x],
                            })
                          }
                        />
                        {x}
                      </label>
                    ))}
                    {!data.rights[d.role].length && <p>Nur Lesezugriff</p>}
                    {d.manager && (
                      <p>
                        <LockKeyhole /> Geschütztes Verwaltungskonto
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <label>
                      Mandantennummer
                      <input
                        type="number"
                        min={1}
                        max={2147483647}
                        required
                        disabled={!d.create}
                        value={d.id || ""}
                        onChange={(e) =>
                          edit({ ...d, id: Number(e.target.value) })
                        }
                      />
                    </label>
                    {!d.create && (
                      <label>
                        <input
                          type="checkbox"
                          checked={d.archived}
                          onChange={(e) =>
                            edit({ ...d, archived: e.target.checked })
                          }
                        />{" "}
                        Archiviert
                      </label>
                    )}
                    <p>
                      Im Archiv bleiben Daten und Zuweisungen erhalten. Bei
                      Reaktivierung gelten die Zuweisungen wieder.
                    </p>
                  </>
                )}
              </article>
              <article>
                {d.kind === "member" ? (
                  <>
                    <h3>
                      Mandanten · {selected.size} von {data.clients.length}
                    </h3>
                    <input
                      type="search"
                      placeholder="Nummer oder Name"
                      aria-label="Mandanten suchen"
                      value={term}
                      onChange={(e) => find(e.target.value)}
                    />
                    <div className="line">
                      <button
                        type="button"
                        onClick={() =>
                          batch(
                            targets.map((x) => x.id),
                            true,
                          )
                        }
                      >
                        Alle {targets.length} auswählen
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          batch(
                            targets.map((x) => x.id),
                            false,
                          )
                        }
                      >
                        Auswahl der Treffer lösen
                      </button>
                    </div>
                    <div className="picker">
                      {targets.map((f) => (
                        <label key={f.id}>
                          <input
                            type="checkbox"
                            checked={selected.has(f.id)}
                            onChange={(e) => batch([f.id], e.target.checked)}
                          />
                          {f.id} · {f.name} {f.archived ? "(Archiv)" : ""}
                        </label>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <h3>Zugewiesene Benutzer</h3>
                    <p>Zugriffe werden im Benutzerprofil verwaltet.</p>
                    {data.members
                      .filter((u) => u.clients.includes(d.id))
                      .map((u) => (
                        <p key={u.actor}>
                          {u.name || u.actor} · {u.active ? u.role : "Gesperrt"}
                        </p>
                      ))}
                  </>
                )}
              </article>
            </fieldset>
            <div className="line">
              <button type="button" disabled={busy} onClick={() => open()}>
                Zurück
              </button>
              {!(d.kind === "member" && d.manager) && (
                <button disabled={busy} className="primary">
                  {busy ? "Speichern …" : "Speichern"}
                </button>
              )}
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
