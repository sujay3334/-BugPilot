import React, { useState } from "react";
import { statuses, priorities } from "./options";
export function late(x) {
  const d = new Date();
  const today = [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
  return Boolean(x.dueDate && x.dueDate < today && x.status !== "Resolved");
}
export function Deadline({ item }) {
  return item.dueDate ? (
    <span className={late(item) ? "late deadline" : "deadline"}>
      {late(item) ? "Overdue · " : "Due "}
      {item.dueDate}
    </span>
  ) : null;
}
export function Board({ items, move, open }) {
  const [target, setTarget] = useState("");
  return (
    <div className="board">
      {statuses.map((status, index) => {
        const group = items.filter((x) => x.status === status);
        return (
          <div
            key={status}
            className={"lane " + (target === status ? "target" : "")}
            data-lane={status}
            onDragOver={(e) => {
              e.preventDefault();
              setTarget(status);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setTarget("");
              const item = items.find(
                (x) => x.id === e.dataTransfer.getData("text/plain"),
              );
              if (item && item.status !== status) move(item, status);
            }}
          >
            <h2>
              <i
                style={{
                  color: ["#aaa", "#73c6ff", "#ac92ff", "#54d8b0"][index],
                }}
              >
                ●
              </i>{" "}
              {status} <span>{group.length}</span>
            </h2>
            {!group.length && <p>Drop an issue here</p>}
            {group.map((x) => (
              <div
                className="ticket"
                key={x.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", x.id)}
                onDragEnd={() => setTarget("")}
              >
                <button onClick={() => open(x)}>
                  <span>
                    {x.project} · {x.id.slice(0, 6)}
                  </span>
                  <b>{x.title}</b>
                  <span
                    style={{
                      color: ["#ff7986", "#ffb363", "#a894ff", "#54d8b0"][
                        priorities.indexOf(x.priority)
                      ],
                    }}
                  >
                    {x.priority}
                  </span>
                  <Deadline item={x} />
                </button>
                <select
                  aria-label={"Move " + x.title}
                  value={x.status}
                  onChange={(e) => move(x, e.target.value)}
                >
                  {statuses.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
export function History({ api }) {
  const [events, setEvents] = useState(null);
  React.useEffect(() => {
    api("activities")
      .then(setEvents)
      .catch((e) => setEvents(e.message));
  }, [api]);
  return (
    <div className="panel timeline">
      <h2>Workspace activity</h2>
      {!Array.isArray(events) ? (
        <p>{events || "Loading…"}</p>
      ) : events.length ? (
        events.map((x) => (
          <div key={x.id}>
            <span>{new Date(x.at).toLocaleString()}</span>
            <b>{x.action}</b>
            {x.label}
          </div>
        ))
      ) : (
        <p>No changes yet.</p>
      )}
    </div>
  );
}
