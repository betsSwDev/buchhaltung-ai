"use client";
import Administration from "./Administration";
import React, { useState as S } from "react";
import { login, logout } from "./login";
import { useWorkspace } from "./storage";
import { Operations } from "./Operations";
import {
  LayoutDashboard,
  Inbox,
  Users,
  CheckCheck,
  BookOpen,
  Landmark,
  Search,
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
  Clock3,
  PanelLeft,
  FileText,
  X,
  MessagesSquare,
  CalendarDays,
  ArrowDownUp,
  Layers,
  Check,
} from "lucide-react";
const names = [
    "Übersicht",
    "Posteingang",
    "Mandanten",
    "Freigaben",
    "Buchungen",
    "Bankabgleich",
  ],
  icons = [LayoutDashboard, Inbox, Users, CheckCheck, BookOpen, Landmark],
  money = (n: number) =>
    n.toLocaleString("de-DE", { style: "currency", currency: "EUR" }),
  date = (i: number) => 29 - i + ".12.2026";
function Chart() {
  let [p, P] = S(12),
    v = [38, 60, 54, 76, 71, 100, 83, 104, 126, 113, 139, 157].slice(-p);
  return (
    <article>
      <div className="line">
        <h3>Belegeingang</h3>
        <select value={p} onChange={(e) => P(+e.target.value)}>
          {[12, 6, 3].map((n) => (
            <option key={n} value={n}>
              {n} Monate
            </option>
          ))}
        </select>
      </div>
      <small>Dokumente pro Monat · 2026</small>
      <div className="chart">
        {v.map((n, i) => (
          <div key={i}>
            <b>{n}</b>
            <div style={{ height: n * 0.75 }} />
            <small>
              {
                "Jan Feb Mär Apr Mai Jun Jul Aug Sep Okt Nov Dez".split(" ")[
                  12 - p + i
                ]
              }
            </small>
          </div>
        ))}
      </div>
    </article>
  );
}
import { scenarios, extra } from "./scenarios";
export default function App() {
  const store = useWorkspace();
  const [admin, setAdmin] = S(false);
  if (store.error)
    return (
      <main
        role="alert"
        style={{
          margin: "12vh auto",
          maxWidth: 460,
          padding: 32,
          background: "white",
          borderRadius: 18,
        }}
      >
        <h1>Buchhaltung.ai</h1>
        {store.error}
        <p>
          <button className="primary" onClick={login}>
            Mit Microsoft anmelden
          </button>
        </p>
        <button onClick={() => location.reload()}>Neu laden</button>
      </main>
    );
  if (!store.data) return <main>Testkanzlei wird geladen …</main>;
  if (admin && store.data.manager) return <Administration />;
  return (
    <WorkspaceView
      onAdmin={() => setAdmin(true)}
      {...store}
      data={store.data}
    />
  );
}
function WorkspaceView({
  onAdmin,
  data,
  send,
  busy,
}: ReturnType<typeof useWorkspace> & {
  onAdmin: () => void;
  data: import("./storage").Workspace;
}) {
  const rows = data.rows.map((x) => ({ ...x, n: x.cents / 100 })),
    issues = Object.fromEntries(rows.map((x) => [x.i, x.issue])),
    clients = data.clients.map((x) => x.name);
  type Invoice = (typeof rows)[number];
  let [page, T] = S(0),
    [id, I] = S(0),
    [q, Q] = S(""),
    [scope, M] = S(""),
    [filter, F] = S(""),
    [rev, V] = S(false),
    [chat, D] = S(false),
    [ask, U] = S(""),
    [answer, Y] = S(""),
    [open, O] = S(false),
    [edit, E] = S(false),
    [draft, K] = S(""),
    [simlog, L] = S<string[]>([]);
  const log = [...simlog, ...data.audit];
  const editAllowed = data.rights.includes("Kontieren"),
    approveAllowed = data.rights.includes("Freigeben");
  const r = rows.find((x) => x.i === id && (!scope || scope === x.c)),
    all = rows.filter((x) => !scope || x.c === scope),
    todo = all.filter((x) => x.s === "Offen"),
    risk = all.filter((x) => x.s === "Klärung"),
    sum = (a: Invoice[]) => a.reduce((n, x) => n + x.n, 0);
  function go(n: number) {
    T(n);
    Q("");
    F("");
    O(false);
    E(false);
    D(false);
  }
  function pick(x: Invoice) {
    I(x.i);
    O(true);
    E(false);
  }
  function update(obj: Partial<Invoice>, msg: string) {
    if (!r) return;
    const action = obj.k
      ? "edit"
      : obj.b
        ? "match"
        : obj.s === "Freigegeben"
          ? "approve"
          : "reject";
    void send("invoices/" + r.i, {
      revision: r.revision,
      action,
      account: obj.k,
    }).then((ok) => {
      if (ok) E(false);
    });
  }
  let list = all.filter(
    (x) =>
      (x.f + x.c + "RE-" + (4711 - x.i) + x.k)
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (!filter || x.s === filter) &&
      (page !== 3 || !["Abgelehnt", "Freigegeben"].includes(x.s)),
  );
  if (filter === "Bank offen")
    list = all.filter(
      (x) => !x.b && x.f.toLowerCase().includes(q.toLowerCase()),
    );
  if (rev) list.sort((a, b) => b.n - a.n);
  function table(arr: Invoice[]) {
    return (
      <div className="table">
        <table>
          <thead>
            <tr>
              <th>Beleg / Absender</th>
              <th>Mandant</th>
              {page === 4 && <th>Konto</th>}
              <th>Status</th>
              <th>
                <button onClick={() => V(!rev)}>
                  Betrag <ArrowDownUp size={13} />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {arr.map((x) => (
              <tr
                tabIndex={0}
                key={x.i}
                className={open && id === x.i ? "chosen" : ""}
                onKeyDown={(e) => e.key === "Enter" && pick(x)}
                onClick={() => pick(x)}
              >
                <td>
                  <strong>{x.f}</strong>
                  <small>
                    RE-{4711 - x.i} · {date(x.i)}
                  </small>
                </td>
                <td>{x.c}</td>
                {page === 4 && <td>{x.k}</td>}
                <td>
                  <em
                    className={
                      x.s === "Klärung"
                        ? "orange"
                        : x.b || x.s === "Freigegeben"
                          ? "green"
                          : ""
                    }
                  >
                    {page === 5 ? (x.b ? "Zugeordnet" : "Ungeklärt") : x.s}
                  </em>
                </td>
                <td>{money(x.n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!arr.length && <p>Keine passenden Belege.</p>}
      </div>
    );
  }
  let stats: [string, number, number, string][] = [
    ["Belege", all.length, 1, ""],
    ["Freigaben", todo.length, 3, "Offen"],
    ["Klärungsfälle", risk.length, 3, "Klärung"],
    ["Bank offen", all.filter((x) => !x.b).length, 5, "Bank offen"],
  ];
  function metric([label, value, n, f]: [string, number, number, string]) {
    return (
      <button
        key={label}
        className="metric"
        onClick={() => {
          go(n);
          F(f);
        }}
      >
        <small>
          {label} <ArrowUpRight size={15} />
        </small>
        <big>{value}</big>
      </button>
    );
  }
  let tasks = (
    <article>
      <div className="line">
        <h3>Zuerst prüfen</h3>
        <button onClick={() => go(3)}>
          Alle ansehen <ArrowRight />
        </button>
      </div>
      {risk.map((x) => (
        <button className="task" key={x.i} onClick={() => pick(x)}>
          <i>{x.c[0]}</i>
          <div>
            {issues[x.i] || "Rückfrage"}
            <small>
              {x.c} · {x.f}
            </small>
          </div>
          <ChevronRight />
        </button>
      ))}
      {!risk.length && <p>Keine Klärungsfälle.</p>}
    </article>
  );
  let detail = r && (
    <article className="detail">
      <div className="line">
        <h3>{page === 5 ? "Bankabgleich" : "Beleg prüfen"}</h3>
        <button aria-label="Schließen" onClick={() => O(false)}>
          <X />
        </button>
      </div>
      {r.s === "Klärung" && (
        <p className="notice">
          {issues[id] || "Rückfrage"} · Freigabe gesperrt. Unabhängige Prüfung
          erforderlich.
        </p>
      )}
      <small>
        {r.c} · {date(id)}
      </small>
      <h2>{r.f}</h2>
      <section className="paper">
        <FileText />
        <h3>Rechnung RE-{4711 - id}</h3>
        <p>An {r.c}</p>
        <div className="line">
          Netto <b>{money(r.n / 1.19)}</b>
        </div>
        <div className="line">
          USt. 19 % <b>{money(r.n - r.n / 1.19)}</b>
        </div>
        <hr />
        <div className="line">
          Gesamt <b>{money(r.n)}</b>
        </div>
      </section>
      {page === 5 ? (
        <>
          <p>
            Kontoumsatz · {r.f}
            <br />− {money(r.n)} · Referenz RE-{4711 - id}
          </p>
          <button
            className="primary"
            disabled={
              !data.rights.includes("Bankzuordnung") ||
              r.b ||
              !!issues[id] ||
              r.s === "Abgelehnt"
            }
            onClick={() => update({ b: true }, "Zuordnung bestätigt")}
          >
            {r.b ? "Zugeordnet" : "Zuordnung bestätigen"}
          </button>
        </>
      ) : (
        <>
          <p>
            SKR03 · Konto {r.k} · {r.s}
          </p>
          <small>
            Vorschlag aus der letzten Zuordnung für {r.f}. Quelle · Rechnung RE-
            {4711 - id}
          </small>
          {edit ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                update(
                  { b: false, k: draft, s: issues[id] ? "Klärung" : "Offen" },
                  "Konto geändert · erneute Prüfung",
                );
              }}
            >
              <input
                required
                pattern="[0-9]{4}"
                value={draft}
                onChange={(e) => K(e.target.value)}
              />
              <button>Speichern</button>
            </form>
          ) : (
            <div className="actions">
              <button
                disabled={!editAllowed}
                onClick={() => {
                  K(r.k);
                  E(true);
                }}
              >
                Bearbeiten
              </button>
              <button
                disabled={!approveAllowed || r.b || r.s !== "Offen"}
                onClick={() => update({ s: "Abgelehnt" }, "Abgelehnt")}
              >
                Ablehnen
              </button>
              <button
                className="primary"
                disabled={!approveAllowed || r.s !== "Offen" || !!issues[id]}
                onClick={() => update({ s: "Freigegeben" }, "Freigegeben")}
              >
                Freigeben
              </button>
            </div>
          )}
        </>
      )}
      <small>Lokaler Testbestand · Keine Übertragung</small>
      {log.slice(0, 2).map((t, j) => (
        <p key={j}>{t}</p>
      ))}
    </article>
  );
  let [sc, SC] = S(0),
    [step, ST] = S(0),
    [done, Z] = S({}),
    [period, P] = S("Dezember"),
    [tab, TT] = S(0);
  let example = scenarios[sc],
    end = step === example.length - 2;
  function record(t: string) {
    L([
      new Date().toLocaleString("de-DE") +
        " · " +
        t +
        " · " +
        (scope || "Kanzlei"),
      ...simlog,
    ]);
  }
  function choices(items: string[], fn: (i: number) => void) {
    return items.map((t, i) => (
      <button
        key={i}
        className={"task " + (page === 11 && sc === i ? "chosen" : "")}
        onClick={() => fn(i)}
      >
        <i>{i + 1}</i>
        <div>{t}</div>
        <ChevronRight />
      </button>
    ));
  }
  let other = [6, 7, 9].includes(page) ? (
    <Operations page={page} scope={scope} data={data} send={send} />
  ) : page === 8 ? (
    <article>
      <div className="line">
        <h3>Rechnungsvolumen nach Lieferant</h3>
        <select value={period} onChange={(e) => P(e.target.value)}>
          <option>Dezember</option>
          <option>16.–22. Dezember</option>
          <option>23.–29. Dezember</option>
        </select>
      </div>
      {all
        .filter(
          (x) =>
            period === "Dezember" ||
            (period.startsWith("23") ? x.i < 7 : x.i >= 7),
        )
        .map((x) => (
          <button
            key={x.i}
            className="task"
            onClick={() => {
              go(4);
              pick(x);
            }}
          >
            <div>
              {x.f}
              <div className="bar" style={{ width: x.n / 24 + "%" }} />
            </div>
            {money(x.n)}
            <ChevronRight />
          </button>
        ))}
    </article>
  ) : page === 10 ? (
    <article>
      <h3>Aktivitäten im Testbestand</h3>
      <p>
        Rolle · {data.role}
        Zahlungsverkehr deaktiviert.
      </p>
      {log.length ? (
        log.map((t, i) => (
          <div className="job" key={i}>
            {t}
          </div>
        ))
      ) : (
        <p>Noch keine Aktionen protokolliert.</p>
      )}
    </article>
  ) : page === 11 ? (
    <div className="lab">
      <article>
        {choices(
          scenarios.map((x) => x[0]),
          (i) => {
            SC(i);
            ST(0);
          },
        )}
      </article>
      <article>
        <small>
          Testfall {sc + 1} von 12 · {scope || "Kanzlei"} · isolierte
          Beispieldaten
        </small>
        <h2>{example[0]}</h2>
        <p>{example[1]}</p>
        {example.slice(2, step + 2).map((t) => (
          <p className="result" key={t}>
            {t.split("|")[1]}
          </p>
        ))}
        {end ? (
          <em className="green">Simulation beendet</em>
        ) : (
          <button
            className="primary next"
            onClick={() => {
              ST(step + 1);
              record(example[0] + " · " + example[step + 2]);
            }}
          >
            {example[step + 2].split("|")[0]} <ArrowRight />
          </button>
        )}
        <button onClick={() => ST(0)}>Neu starten</button>
      </article>
    </div>
  ) : page === 12 ? (
    <article>
      <h2>{scope}</h2>
      <p>
        Mandant {data.clients.find((x) => x.name === scope)?.id} · SKR03 ·
        Dezember 2026
      </p>
      {choices(
        [
          "Dokumente",
          "Buchungen",
          "Bankabgleich",
          "Personal & Lohn",
          "Fristen",
          "Auswertungen",
        ],
        (i) => go([1, 4, 5, 6, 7, 8][i]),
      )}
    </article>
  ) : null;
  let nav = (
    <nav>
      <div className="logo">
        <Layers />
        <b>buchhaltung.ai</b>
      </div>
      {names.map((s, i) => {
        let Icon = icons[i];
        return (
          <button
            title={s}
            key={s}
            className={page === i ? "on" : ""}
            onClick={() => go(i)}
          >
            <Icon />
            <span>{s}</span>
          </button>
        );
      })}
      <button onClick={logout}>{data.role} · Abmelden</button>
    </nav>
  );
  return (
    <div className="A" inert={busy}>
      {busy && <div role="status">Speichern …</div>}
      {nav}
      <main>
        <header>
          <select
            value={scope}
            onChange={(e) => {
              M(e.target.value);
              go(0);
              Y("");
            }}
          >
            <option value="">Alle Mandanten</option>
            {clients.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <div className="sp" />
          {data.manager && (
            <button className="chosen" onClick={onAdmin}>
              Verwaltung
            </button>
          )}
          <button onClick={() => go(11)}>Simulationen</button>
          <select
            aria-label="Weitere Bereiche"
            value=""
            onChange={(e) => go(+e.target.value)}
          >
            <option disabled value="">
              Weitere Bereiche
            </option>
            {extra.slice(1, 6).map((t, i) => (
              <option key={i} value={6 + i}>
                {t}
              </option>
            ))}
          </select>
          <button
            title="Belege suchen"
            onClick={() => {
              go(1);
              setTimeout(
                () =>
                  document
                    .querySelector<HTMLInputElement>("main article input")
                    ?.focus(),
                50,
              );
            }}
          >
            <Search />
          </button>
          <button className="primary" onClick={() => D(true)}>
            <MessagesSquare /> Assistent
          </button>
        </header>
        <div className="line title">
          <h1>
            {page
              ? names[page] || extra[page - 5]
              : scope || "Kanzleiübersicht"}
          </h1>
          <small>
            <CalendarDays /> Dienstag, 29. Dezember 2026
          </small>
        </div>
        {!page && (
          <div className="grid">
            <article>
              <small>Rechnungsvolumen · Dezember</small>
              <h1>{money(sum(all))}</h1>
              <small>{money(sum(todo))} zur Freigabe bereit</small>
              <div className="stats">{stats.slice(0, 3).map(metric)}</div>
            </article>
            {tasks}
            {scope ? (
              <article>
                <h3>Mandant</h3>
                <p>{scope}</p>
                <button className="primary" onClick={() => go(12)}>
                  Akte öffnen
                </button>
              </article>
            ) : (
              <Chart />
            )}
          </div>
        )}
        {other ||
          (page === 2 ? (
            <article>
              <input
                placeholder="Mandanten suchen"
                value={q}
                onChange={(e) => Q(e.target.value)}
              />
              {clients
                .filter((c) => c.toLowerCase().includes(q.toLowerCase()))
                .map((c) => (
                  <button
                    key={c}
                    className="task"
                    onClick={() => {
                      M(c);
                      go(12);
                      Y("");
                    }}
                  >
                    <i>{c[0]}</i>
                    <div>
                      {c}
                      <small>
                        Nr. {data.clients.find((x) => x.name === c)?.id} ·
                        Digitale Akte
                      </small>
                    </div>
                    <ChevronRight />
                  </button>
                ))}
            </article>
          ) : (
            <div className="split">
              <article style={{ flex: 1, minWidth: 0 }}>
                <div className="line">
                  <h3>
                    {page === 5
                      ? "Kontoumsätze"
                      : page === 3
                        ? "Prüfliste"
                        : page === 4
                          ? "Buchungsvorschläge"
                          : page === 1
                            ? "Eingangsrechnungen"
                            : "Aktuelle Belege"}
                  </h3>
                  <select value={filter} onChange={(e) => F(e.target.value)}>
                    <option value="">Alle Status</option>
                    {(page === 5
                      ? ["Bank offen"]
                      : page === 3
                        ? ["Offen", "Klärung"]
                        : ["Offen", "Klärung", "Freigegeben", "Abgelehnt"]
                    ).map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                {page > 0 && (
                  <input
                    placeholder="Lieferant, Mandant oder Beleg suchen"
                    value={q}
                    onChange={(e) => Q(e.target.value)}
                  />
                )}{" "}
                {table(list)}
              </article>
              {open && (
                <div className="drawer" style={{ width: 425 }}>
                  {detail}
                </div>
              )}
            </div>
          ))}
        {chat && (
          <div className="drawer chat">
            <article>
              <div className="line">
                <h3>Kanzleiassistent</h3>
                <button onClick={() => D(false)}>
                  <X />
                </button>
              </div>
              <small>{scope || "Alle Mandanten"} · Lokale Beispieldaten</small>
              {["Welche Belege sind offen?", "Was muss ich klären?"].map(
                (t) => (
                  <button key={t} className="task" onClick={() => Y(t)}>
                    {t}
                  </button>
                ),
              )}
              {answer && (
                <>
                  <p>{answer}</p>
                  {(/klär|fehl|problem/i.test(answer) ? risk : todo).map(
                    (x) => (
                      <button
                        className="task"
                        key={x.i}
                        onClick={() => {
                          D(false);
                          if (page === 2 || page > 5) go(1);
                          pick(x);
                        }}
                      >
                        {x.f} · RE-{4711 - x.i}
                        <ChevronRight />
                      </button>
                    ),
                  )}
                  <small>
                    Quelle ·{" "}
                    {/klär|fehl|problem/i.test(answer)
                      ? "Klärungsfälle"
                      : "Offene Freigaben"}
                  </small>
                </>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  Y(ask);
                  U("");
                }}
              >
                <input
                  required
                  placeholder="Nach offenen Belegen fragen"
                  value={ask}
                  onChange={(e) => U(e.target.value)}
                />
                <button>
                  <ArrowRight />
                </button>
              </form>
            </article>
          </div>
        )}
        <small style={{ marginTop: 20 }}>
          Premium Edition · Lokale Demo · Nur Beispieldaten · PostgreSQL · keine
          Echtbuchungen
        </small>
      </main>
    </div>
  );
}
