import React, { useEffect, useState } from "react";

export default function Auth({ children }) {
  const [email, setEmail] = useState(null),
    [ready, setReady] = useState(false);
  const [signup, setSignup] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function check() {
    try {
      const res = await fetch("/api/auth/me");
      if (res.status === 401) setEmail(null);
      else if (res.ok) setEmail((await res.json()).email);
      else throw Error();
    } catch {
      setError("Could not connect to Kitroom. Please try again.");
    } finally {
      setReady(true);
    }
  }
  useEffect(() => {
    const update = (e) => {
      if (e.key === "kitroom-auth") check();
    };
    check();
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);
  async function submit(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const action = email ? "signout" : signup ? "signup" : "signin";
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw Error((await res.json()).error);
      setEmail(action === "signout" ? null : (await res.json()).email);
      setSignup(false);
      localStorage.setItem("kitroom-auth", Date.now().toString());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (!ready) return <main>Opening Kitroom…</main>;
  if (email)
    return (
      <>
        {error && <p role="alert">{error}</p>}
        {children(
          <form onSubmit={submit}>
            <button disabled={busy}>Sign out</button>
          </form>,
          check,
          email,
        )}
      </>
    );
  return (
    <>
      <header>
        <div className="brand">
          <span className="logo">▤</span> Kitroom
        </div>
      </header>
      <main className="auth">
        <form key={signup} onSubmit={submit}>
          <h1>{signup ? "Create an account" : "Sign in"}</h1>
          <p>
            {signup
              ? "Join the shared equipment inventory."
              : "Access your equipment inventory."}
          </p>
          <label>
            Email
            <input
              name="email"
              type="email"
              autoComplete="email"
              maxLength="254"
              required
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              minLength={signup ? 8 : 1}
              maxLength="128"
              required
            />
          </label>
          {signup && <small>Use at least 8 characters.</small>}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {signup ? "Create account" : "Sign in"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setSignup(!signup);
              setError("");
            }}
          >
            {signup ? "Already registered? Sign in" : "New to Kitroom? Sign up"}
          </button>
        </form>
      </main>
    </>
  );
}
