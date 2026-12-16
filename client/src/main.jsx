import {flushSync} from "react-dom";
import { download } from "./export";
import { Board, History, Deadline, late } from "./Board";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Login, Projects } from "./Account";
import { priorities, statuses } from "./options";
import "./style.css";
const colors = ["#ff7986", "#ffb363", "#a894ff", "#54d8b0"],
  states = ["#bbbccc", "#7dbaff", "#b99aff", "#54d8b0"];
async function api(route, options) {
  const response = await fetch("/api/" + route, {
    ...options,
    headers: { "Content-Type": "application/json", "X-BugPilot": "1" },
  });
  if (response.status === 401 && !route.startsWith("auth/")) location.reload();
  if (response.status === 401 && route === "auth/me") return null;
  const body = await response.json().catch(() => null);
  if (!response.ok || !body)
    throw Error(body?.error || "API unavailable. Check the server and retry.");
  return body;
}
function Summary({ items }) {
  const total = items.length,
    open = items.filter((x) => x.status !== "Resolved");
  const counts = [
    total,
    open.length,
    open.filter((x) => x.priority === "Critical").length,
    total - open.length,
  ];
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() + i - 6);
    return {
      label: date.toLocaleDateString("en", { weekday: "short" }),
      count: items.filter(
        (x) => new Date(x.createdAt).toDateString() === date.toDateString(),
      ).length,
    };
  });
  const distribution = priorities.map(
    (p) => items.filter((x) => x.priority === p).length,
  );
  let start = 0;
  const stops = distribution.map((n, i) => {
    const end = start + (360 * n) / (total || 1);
    const stop = colors[i] + " " + start + "deg " + end + "deg";
    start = end;
    return stop;
  });
  return (
    <>
      <section>
        {["Total issues", "Open issues", "Critical open", "Resolved"].map(
          (label, i) => (
            <div className="panel" key={label}>
              <div className="flex">
                <span>{label}</span>
                <i
                  style={{
                    color: [colors[2], "#79baff", colors[0], colors[3]][i],
                  }}
                >
                  {["◇", "◷", "⚠", "✓"][i]}
                </i>
              </div>
              <div className="metric">{counts[i]}</div>
            </div>
          ),
        )}
      </section>
      <section className="charts">
        <div className="panel">
          <div className="flex">
            <h2>Issues created</h2>
            <span>Last 7 days</span>
          </div>
          <div className="bars">
            {days.map((d) => (
              <div
                key={d.label}
                className="bar"
                style={{
                  height:
                    (85 * d.count) /
                      Math.max(1, ...days.map((day) => day.count)) +
                    "%",
                }}
              >
                <em>{d.count}</em>
                <span>{d.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="panel">
          <h2>Priority breakdown</h2>
          <div className="flex" style={{ height: 200 }}>
            <div
              className="ring"
              style={{
                background: total
                  ? "conic-gradient(" + stops.join(",") + ")"
                  : "#333",
              }}
            >
              <div>
                <b className="metric">{total}</b>
                <span>Issues</span>
              </div>
            </div>
            <div className="legend">
              {priorities.map((p, i) => (
                <div className="flex" key={p}>
                  <div>
                    <span style={{ color: colors[i] }}>● </span>
                    {p}
                  </div>
                  {distribution[i]}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
function Editor({ item, close, save, projects, remove }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (!fields.title.trim()) return setError("Enter an issue title.");
    setBusy(true);
    try {
      await save(fields);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <h2>{item.id ? "Edit issue" : "New issue"}</h2>
        <label>
          Issue title
          <input
            required
            name="title"
            defaultValue={item.title}
            maxLength={90}
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            maxLength={2000}
            defaultValue={item.description}
            placeholder="What happened? How can you reproduce it?"
          />
        </label>
        <label>
          Due date
          <input type="date" name="dueDate" defaultValue={item.dueDate} />
        </label>
        {Object.entries({
          project: projects,
          priority: priorities,
          status: statuses,
        }).map(([key, values]) => (
          <label key={key}>
            {key[0].toUpperCase() + key.slice(1)}
            <select name={key} defaultValue={item[key]}>
              {values.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
        {error && <p role="alert">{error}</p>}
        {item.id && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (confirm("Delete this issue?")) {
                setBusy(true);
                try {
                  await remove();
                } catch (e) {
                  setError(e.message);
                  setBusy(false);
                }
              }
            }}
          >
            Delete issue
          </button>
        )}
        <div className="flex">
          <button disabled={busy} type="button" onClick={close}>
            Cancel
          </button>
          <button disabled={busy} className="primary">
            {busy ? "Saving…" : "Save issue"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
function App() {
  const [account, setAccount] = useState(null),
    [projects, setProjects] = useState([]),
    [selected, select] = useState("");
  const [items, setItems] = useState([]),
    [query, setQuery] = useState(""),
    [mode, setMode] = useState(""),
    [draft, setDraft] = useState(null),
    [page, go] = useState("Overview"),
    [priority, filterPriority] = useState(""),
    [status, filterStatus] = useState(""),
    [overdue, filterLate] = useState(false),
    [error, setError] = useState("");
  const [light, setLight] = useState(
    () => localStorage.getItem("bp-theme") === "light",
  );
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    localStorage.setItem("bp-theme", light ? "light" : "dark");
  }, [light]);
  useEffect(() => {
    function key(e) {
      if (
        !account ||
        draft ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target.closest("input,textarea,select,[contenteditable]")
      )
        return;
      if (e.key === "/") {
        e.preventDefault();
        if (page === "Activity") flushSync(()=>go("All issues"));
        document.querySelector("input[type=search]")?.focus();
      }
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setDraft({
          priority: "Medium",
          project: selected || projects[0]?.name,
        });
      }
      if (e.key.toLowerCase() === "b") go("Board");
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [account, draft, projects, selected, page]);
  async function sample() {
    setAdding(true);
    try {
      const project = await api("sample", { method: "POST" });
      await load();
      clear();
      select(project.name);
      go("Overview");
    } catch (e) {
      setError(e.message);
    } finally {
      setAdding(false);
    }
  }
  function clear() {
    filterPriority("");
    filterStatus("");
    filterLate(false);
    setQuery("");
  }
  async function move(item, status) {
    try {
      const updated = await api("issues/" + item.id, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setItems((old) => old.map((x) => (x.id === updated.id ? updated : x)));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }
  async function load() {
    setError("");

    try {
      const [info, user] = await Promise.all([api("health"), api("auth/me")]);
      if (!user) {
        setAccount(null);
        setMode(info.mode);
        return;
      }
      const [rows, list] = await Promise.all([api("issues"), api("projects")]);
      setAccount(user);
      setProjects(list);
      setItems(rows);
      setMode(info.mode);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function save(fields) {
    const row = await api(draft.id ? "issues/" + draft.id : "issues", {
      method: draft.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    setItems((prev) =>
      draft.id ? prev.map((x) => (x.id === row.id ? row : x)) : [row, ...prev],
    );
    if (selected && selected !== row.project) select("");
    clear();
    if (page === "Activity") go("Board");
    setDraft(null);
    setQuery("");
  }
  if (!account)
    return mode ? (
      <Login mode={mode} api={api} done={load} />
    ) : (
      <div className="login">
        {error ? (
          <button onClick={load}>{error} · Retry</button>
        ) : (
          "Connecting…"
        )}
      </div>
    );
  const scoped = items.filter((x) => !selected || selected === x.project);
  const visible = scoped.filter(
    (x) =>
      (!priority || x.priority === priority) &&
      (!status || x.status === status) &&
      (!overdue || late(x)) &&
      [x.title, x.description, x.id, x.project, x.priority, x.status]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <aside>
        <strong>
          <img src="/bugpilot.png" alt="" />
          BugPilot
        </strong>
        <small>WORKSPACE</small>
        {["Overview", "All issues", "Board", "Activity"].map((name) => (
          <button
            key={name}
            className={page === name ? "on" : ""}
            onClick={() => go(name)}
          >
            {name}
          </button>
        ))}
        <footer>
          <span>
            N　New issue
            <br />
            B　Board
            <br />
            /　Search
          </span>
        </footer>
      </aside>
      <main>
        <div className="tools flex">
          <span>{account.email}</span>
          <button onClick={() => setLight(!light)}>
            {light ? "☾ Dark mode" : "☀ Light mode"}
          </button>
          {!projects.some(
            (p) => p.name.toLowerCase() === "miniutz · sample",
          ) && (
            <button disabled={adding} onClick={sample}>
              {adding ? "Adding…" : "Add sample project"}
            </button>
          )}
          <button
            onClick={async () => {
              try {
                await api("auth/logout", { method: "POST" });
                location.reload();
              } catch (e) {
                setError(e.message);
              }
            }}
          >
            Sign out
          </button>
        </div>
        <article>
          <div className="flex">
            <div>
              <h1>{page}</h1>
              <p>
                {error
                  ? "Disconnected"
                  : !mode
                    ? "Connecting…"
                    : mode === "demo"
                      ? "Demo · Accounts and data reset when the server restarts"
                      : "MongoDB · Local workspace"}
              </p>
            </div>
            <button
              className="primary"
              disabled={!mode}
              onClick={() =>
                setDraft({
                  priority: "Medium",
                  project: selected || projects[0]?.name,
                })
              }
            >
              ＋ New issue
            </button>
          </div>
          {error && (
            <div role="alert">
              {error}
              <button onClick={load}>Retry</button>
            </div>
          )}
          {mode && (
            <>
              {page === "Activity" ? (
                <History api={api} />
              ) : (
                <>
                  <Projects
                    projects={projects}
                    api={api}
                    reload={load}
                    select={select}
                    selected={selected}
                  />
                  {page === "Overview" && <Summary items={scoped} />}
                  <div className="tools filters">
                    <select
                      aria-label="Filter priority"
                      value={priority}
                      onChange={(e) => filterPriority(e.target.value)}
                    >
                      <option value="">All priorities</option>
                      {priorities.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter status"
                      value={status}
                      onChange={(e) => filterStatus(e.target.value)}
                    >
                      <option value="">All statuses</option>
                      {statuses.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    <button
                      aria-pressed={overdue}
                      className={overdue ? "on" : ""}
                      onClick={() => filterLate(!overdue)}
                    >
                      Overdue · {scoped.filter(late).length}
                    </button>
                    <button onClick={clear}>Clear filters</button>
                    <button
                      className="export"
                      disabled={!visible.length}
                      onClick={() => download(visible)}
                    >
                      Export CSV ({visible.length})
                    </button>
                  </div>
                  <div className="panel list" style={{ marginTop: 16 }}>
                    <div className="flex">
                      <h2>Issues · {visible.length}</h2>
                      <input
                        type="search"
                        placeholder="Search issues…"
                        aria-label="Search issues"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </div>
                    {page === "Board" ? (
                      <Board items={visible} open={setDraft} move={move} />
                    ) : (
                      <>
                        <div className="row head">
                          <span>ID</span>
                          <div>Issue</div>
                          <span>Project</span>
                          <div>Priority</div>
                          <div>Status</div>
                        </div>
                        {visible.map((x) => {
                          const color = states[statuses.indexOf(x.status)];
                          return (
                            <button
                              key={x.id}
                              className="row"
                              onClick={() => setDraft(x)}
                            >
                              <span>{x.id.slice(0, 8)}</span>
                              <b>
                                {x.title}
                                <Deadline item={x} />
                              </b>
                              <span>{x.project}</span>
                              <div
                                style={{
                                  color: colors[priorities.indexOf(x.priority)],
                                }}
                              >
                                ● {x.priority}
                              </div>
                              <div
                                className="tag"
                                style={{ color, background: color + "18" }}
                              >
                                {x.status}
                              </div>
                            </button>
                          );
                        })}
                      </>
                    )}
                    {!visible.length && (
                      <p style={{ padding: 20 }}>
                        {items.length
                          ? "No matching issues."
                          : "Create your first issue to get started."}
                      </p>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </article>
      </main>
      {draft && (
        <Editor
          projects={projects.map((p) => p.name)}
          remove={async () => {
            await api("issues/" + draft.id, { method: "DELETE" });
            setDraft(null);
            await load();
          }}
          item={draft}
          close={() => setDraft(null)}
          save={save}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
