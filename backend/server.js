import { installAuth, User } from "./auth.js";
import express from "express";
import mongoose from "mongoose";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { fileURLToPath } from "node:url";

const app = express();
const server = createServer(app);
const io = new Server(server, { transports: ["websocket"] });
const statuses = ["Available", "In use", "Maintenance"];
const Item = mongoose.model(
  "Item",
  new mongoose.Schema({
    ownerEmail: { type: String, required: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    type: { type: String, required: true, trim: true, maxlength: 80 },
    status: { type: String, required: true, enum: statuses },
  }),
);
app.use(express.json({ limit: "8kb" }));
app.param("id", (req, res, next, id) =>
  mongoose.isObjectIdOrHexString(id)
    ? next()
    : res.status(400).json({ error: "Invalid item ID." }),
);
const route = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
installAuth(app, io, route);
function fields(body) {
  for (const key of ["name", "type", "status"]) {
    if (typeof body?.[key] !== "string")
      throw Object.assign(new Error("Enter a name, type and status."), {
        status: 400,
      });
  }
  return { name: body.name, type: body.type, status: body.status };
}
app.get(
  "/api/items",
  route(async (req, res) =>
    res.json(await Item.find().sort({ _id: -1 }).lean()),
  ),
);
app.post(
  "/api/items",
  route(async (req, res) => {
    const item = await Item.create({
      ...fields(req.body),
      ownerEmail: req.session.email,
    });
    io.emit("items:changed");
    res.status(201).json(item);
  }),
);
app.put(
  "/api/items/:id",
  route(async (req, res) => {
    const item = await Item.findByIdAndUpdate(req.params.id, fields(req.body), {
      new: true,
      runValidators: true,
    });
    if (!item) return res.status(404).json({ error: "Item no longer exists." });
    io.emit("items:changed");
    res.json(item);
  }),
);
app.delete(
  "/api/items/:id",
  route(async (req, res) => {
    const result = await Item.deleteOne({
      _id: req.params.id,
      ownerEmail: req.session.email,
    });
    if (!result.deletedCount) {
      if (!(await Item.exists({ _id: req.params.id }))) {
        return res.status(404).json({ error: "Item no longer exists." });
      }
      return res.status(403).json({ error: "Only the uploader can delete this item." });
    }
    io.emit("items:changed");
    res.sendStatus(204);
  }),
);
app.use(
  express.static(fileURLToPath(new URL("../frontend/dist/", import.meta.url))),
);
app.use((err, req, res, next) => {
  const status = err.name === "ValidationError" ? 400 : err.status || 500;
  res
    .status(status)
    .json({
      error: status < 500 ? err.message : "Unable to access inventory.",
    });
});
await mongoose.connect(
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/equipment",
);
await User.init();
server.listen(process.env.PORT || 3001, () =>
  console.log("Equipment API ready"),
);
