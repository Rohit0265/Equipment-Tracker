import mongoose from "mongoose";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
export const User = mongoose.model(
  "User",
  new mongoose.Schema({
    email: { type: String, unique: true, required: true },
    salt: String,
    hash: Buffer,
  }),
);
const Session = mongoose.model(
  "Session",
  new mongoose.Schema({
    _id: String,
    email: String,
    expiresAt: { type: Date, expires: 0 },
  }),
);
const lifetime = 7 * 24 * 3600 * 1000;
const options = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.COOKIE_SECURE === "true",
  path: "/",
};
const digest = (token) => createHash("sha256").update(token).digest("hex");
function sessionId(headers) {
  const token = /(?:^|;\s*)kitroom_session=([a-f0-9]{64})(?:;|$)/.exec(
    headers.cookie || "",
  )?.[1];
  return token && digest(token);
}
async function lookup(headers) {
  const id = sessionId(headers);
  return (
    id && Session.findOne({ _id: id, expiresAt: { $gt: new Date() } }).lean()
  );
}
export function installAuth(app, io, route) {
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  for (const action of ["signup", "signin"]) {
    app.post(
      "/api/auth/" + action,
      route(async (req, res) => {
        const email =
          typeof req.body?.email === "string" &&
          req.body.email.trim().toLowerCase();
        const password = req.body?.password;
        if (
          !email ||
          email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          typeof password !== "string" ||
          password.length > 128
        ) {
          return res
            .status(400)
            .json({
              error: "Enter a valid email and password (up to 128 characters).",
            });
        }
        if (action === "signup") {
          if (password.length < 8)
            return res
              .status(400)
              .json({ error: "Use at least 8 characters for your password." });
          const salt = randomBytes(16).toString("hex");
          const hash = await derive(password, salt, 64);
          try {
            await User.create({ email, salt, hash });
          } catch (err) {
            if (err.code === 11000)
              return res
                .status(409)
                .json({ error: "This email is already registered." });
            throw err;
          }
        } else {
          const user = await User.findOne({ email });
          const hash = await derive(password, user?.salt || "kitroom", 64);
          if (!user || !timingSafeEqual(user.hash, hash))
            return res
              .status(401)
              .json({ error: "Incorrect email or password." });
        }
        const token = randomBytes(32).toString("hex");
        await Session.create({
          _id: digest(token),
          email,
          expiresAt: new Date(Date.now() + lifetime),
        });
        res
          .cookie("kitroom_session", token, { ...options, maxAge: lifetime })
          .status(action === "signup" ? 201 : 200)
          .json({ email });
      }),
    );
  }
  app.post(
    "/api/auth/signout",
    route(async (req, res) => {
      const id = sessionId(req.headers);
      if (id) {
        await Session.deleteOne({ _id: id });
        io.in(id).disconnectSockets(true);
      }
      res.clearCookie("kitroom_session", options).sendStatus(204);
    }),
  );
  app.use(
    "/api",
    route(async (req, res, next) => {
      req.session = await lookup(req.headers);
      if (!req.session)
        return res.status(401).json({ error: "Please sign in." });
      next();
    }),
  );
  app.get("/api/auth/me", (req, res) => res.json({ email: req.session.email }));
  io.use(async (socket, next) => {
    try {
      const session = await lookup(socket.handshake.headers);
      if (!session) return next(new Error("Please sign in."));
      socket.data.session = session;
      next();
    } catch {
      next(new Error("Could not verify session."));
    }
  });
  io.on("connection", (socket) => {
    const session = socket.data.session;
    socket.join(session._id);
    const expiry = setTimeout(
      () => socket.disconnect(true),
      session.expiresAt - Date.now(),
    );
    socket.on("disconnect", () => clearTimeout(expiry));
  });
}
