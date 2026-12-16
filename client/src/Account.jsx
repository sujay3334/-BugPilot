import React, { useState } from "react";
export function Login({ api, done, mode }) {
  const [signup, toggle] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("auth/" + (signup ? "register" : "login"), {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
      });
      done();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login">
      <form className="panel" onSubmit={submit}>
        <strong>
          <img src="/bugpilot.png" alt="" />
          BugPilot
        </strong>
        <h1>{signup ? "Create account" : "Sign in"}</h1>
        <p>
          {mode === "demo"
            ? "Temporary demo · Use a test password. Accounts reset on server restart."
            : "Your private issue workspace"}
        </p>
        <label>
          Email
          <input type="email" name="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            required
            minLength={8}
            placeholder="At least 8 characters"
            autoComplete={signup ? "new-password" : "current-password"}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {signup ? "Create account" : "Sign in"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            toggle(!signup);
            setError("");
          }}
        >
          {signup ? "Already registered? Sign in" : "Create an account"}
        </button>
      </form>
    </div>
  );
}
export function Projects({ projects, api, reload, select, selected }) {
  const [error, setError] = useState("");
  async function change(method, item) {
    const name =
      method === "DELETE"
        ? null
        : prompt("Project name", item?.name || "")?.trim();
    if (method === "DELETE" ? !confirm("Delete " + item.name + "?") : !name)
      return;
    try {
      await api("projects" + (item ? "/" + item.id : ""), {
        method,
        body: name ? JSON.stringify({ name }) : undefined,
      });
      select("");
      setError("");
      await reload();
    } catch (e) {
      setError(e.message);
    }
  }
  const current = projects.find((x) => x.name === selected);
  return (
    <>
      <div className="tools">
        <select
          aria-label="Filter project"
          value={selected}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id}>{p.name}</option>
          ))}
        </select>
        <button onClick={() => change("POST")}>＋ Project</button>
        {current && (
          <>
            <button onClick={() => change("PATCH", current)}>Rename</button>
            <button onClick={() => change("DELETE", current)}>
              Delete project
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
