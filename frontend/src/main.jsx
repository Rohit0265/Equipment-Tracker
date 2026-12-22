import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import Auth from "./Auth.jsx";
import "./style.css";

const statuses = ["Available", "In use", "Maintenance"];
const empty = { name: "", type: "", status: "Available" };
function App({ signout, check }) {
  const [items, setItems] = useState([]),
    [live, setLive] = useState(false);
  const [loaded, setLoaded] = useState(false),
    [error, setError] = useState("");
  const [form, setForm] = useState(empty),
    [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false),
    [issue, setIssue] = useState("");
  const [removing, setRemoving] = useState(null);
  const dialog = useRef(null),
    refresh = useRef(null);
  useEffect(() => {
    let revision = 0,
      active = true;
    async function load() {
      const current = ++revision;
      try {
        const response = await fetch("/api/items");
        if (response.status === 401) {
          check();
          return;
        }
        if (!response.ok) throw Error();
        const rows = await response.json();
        if (active && current === revision) {
          setItems(rows);
          setLoaded(true);
          setError("");
        }
      } catch {
        if (active && current === revision)
          setError("Could not load inventory.");
      }
    }
    refresh.current = load;
    const socket = io({ transports: ["websocket"] });
    socket.on("connect", () => {
      setLive(true);
      load();
    });
    socket.on("disconnect", (reason) => {
      setLive(false);
      if (reason === "io server disconnect") check();
    });
    socket.on("connect_error", (err) => {
      if (err.message === "Please sign in.") check();
    });
    socket.on("items:changed", load);
    load();
    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);
  function open(item = null, remove = false) {
    setEditing(item);
    setRemoving(remove);
    setForm(item || empty);
    setIssue("");
    dialog.current.showModal();
  }
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setIssue("");
    try {
      const url = "/api/items" + (editing ? "/" + editing._id : "");
      const res = await fetch(url, {
        method: removing ? "DELETE" : editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: removing ? undefined : JSON.stringify(form),
      });
      if (res.status === 401) {
        check();
        return;
      }
      if (!res.ok) throw Error((await res.json()).error);
      dialog.current.close();
      await refresh.current();
    } catch (err) {
      setIssue(err.message || "Unable to save changes.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header>
        <div className="brand">
          <span className="logo">▤</span> Kitroom
        </div>
        <div className="account">
          <span className="connection">
            <i className={live ? "on" : ""} />
            {live ? "Live sync" : "Connecting"}
          </span>
          {signout}
        </div>
      </header>
      <main>
        <div className="intro">
          <div>
            <h1>Equipment inventory</h1>
            <p>Track your equipment and its availability.</p>
          </div>
          <button className="primary" onClick={() => open()}>
            ＋ Add equipment
          </button>
        </div>
        <section className="stats">
          {["Total equipment", ...statuses].map((label, i) => (
            <article key={label}>
              <span>
                <i className={"dot d" + i} />
                {label}
              </span>
              <strong>
                {loaded
                  ? i
                    ? items.filter((x) => x.status === label).length
                    : items.length
                  : "—"}
              </strong>
            </article>
          ))}
        </section>
        <section className="inventory">
          <h2>All equipment</h2>
          {error && (
            <p role="alert">
              {error} <button onClick={() => refresh.current()}>Retry</button>
            </p>
          )}
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {["Name", "Type", "Status", "Actions"].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <b>{item.name}</b>
                    </td>
                    <td>{item.type}</td>
                    <td>
                      <span
                        className={"badge b" + statuses.indexOf(item.status)}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td>
                      <button onClick={() => open(item)}>Edit</button>{" "}
                      <button onClick={() => open(item, true)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!items.length && !error && (
            <div className="empty">
              <span className="box">▤</span>
              <h3>
                {loaded ? "Your inventory is empty" : "Loading inventory…"}
              </h3>
              {loaded && (
                <p>Add your first piece of equipment to get started.</p>
              )}
            </div>
          )}
        </section>
      </main>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <form onSubmit={submit}>
          <h2>
            {removing
              ? "Delete equipment"
              : editing
                ? "Edit equipment"
                : "Add equipment"}
          </h2>
          {removing ? (
            <p>Delete “{editing?.name}” from the inventory?</p>
          ) : (
            <>
              {["name", "type"].map((k) => (
                <label key={k}>
                  {k === "name" ? "Equipment name" : "Type"}
                  <input
                    required
                    maxLength={k === "name" ? 100 : 80}
                    value={form[k]}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  />
                </label>
              ))}
              <label>
                Status
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  {statuses.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          {issue && <p role="alert">{issue}</p>}
          <footer>
            <button
              type="button"
              disabled={busy}
              onClick={() => dialog.current.close()}
            >
              Cancel
            </button>
            <button className="primary" disabled={busy}>
              {removing ? "Delete" : editing ? "Save changes" : "Add equipment"}
            </button>
          </footer>
        </form>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <Auth>
    {(signout, check, email) => (
      <App key={email} signout={signout} check={check} />
    )}
  </Auth>,
);
