// server.js
// Import required modules
const express = require("express");
const bodyParser = require("body-parser");

// ===== Dummy Firestore Emulator =====
class FakeDocSnapshot {
  constructor(data) { this._data = data; }
  get exists() { return this._data !== undefined; }
  data() { return this._data; }
}

class FakeDocRef {
  constructor(store, collName, id) {
    this.store = store; // Map<string, Map<string, object>>
    this.collName = collName;
    this.id = id;
  }
  _ensureColl() {
    if (!this.store.has(this.collName)) this.store.set(this.collName, new Map());
    return this.store.get(this.collName);
  }
  async set(data) { this._ensureColl().set(this.id, data); }
  async update(data) {
    const coll = this._ensureColl();
    if (!coll.has(this.id)) { const err = new Error("No document to update"); err.code = "not-found"; throw err; }
    const current = coll.get(this.id);
    coll.set(this.id, { ...current, ...data });
  }
  async delete() { this._ensureColl().delete(this.id); }
  async get() {
    const coll = this._ensureColl();
    const data = coll.get(this.id);
    return new FakeDocSnapshot(data);
  }
}

class FakeCollectionRef {
  constructor(store, collName) { this.store = store; this.collName = collName; }
  doc(id) { return new FakeDocRef(this.store, this.collName, id); }
}

class FakeFirestore {
  constructor() { this._store = new Map(); } // Map<collectionName, Map<docId, data>>
  collection(name) { return new FakeCollectionRef(this._store, name); }
}

const db = new FakeFirestore();

// ===== Express App =====
const app = express();
app.use(bodyParser.json());

// ===== Minimal request logger (no extra deps) =====
let __reqCounter = 0;
app.use((req, res, next) => {
  const id = (++__reqCounter).toString().padStart(4, "0");
  const start = process.hrtime.bigint();

  // capture request basics
  const method = req.method;
  const url = req.originalUrl || req.url;
  const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress;

  // safe body preview
  let bodyPreview = "";
  try {
    if (req.body && Object.keys(req.body).length) {
      const s = JSON.stringify(req.body);
      bodyPreview = s.length > 300 ? s.slice(0, 300) + "...(truncated)" : s;
    }
  } catch (_) { bodyPreview = "(unserializable body)"; }

  // when response finishes, log status & duration
  res.on("finish", () => {
    const end = process.hrtime.bigint();
    const ms = Number(end - start) / 1e6;
    const status = res.statusCode;

    // simple color helpers
    const dim = (t) => `\x1b[2m${t}\x1b[0m`;
    const green = (t) => `\x1b[32m${t}\x1b[0m`;
    const yellow = (t) => `\x1b[33m${t}\x1b[0m`;
    const red = (t) => `\x1b[31m${t}\x1b[0m`;

    const colorStatus =
      status >= 500 ? red(status) :
      status >= 400 ? yellow(status) :
      green(status);

    console.log(
      `[${id}] ${method} ${url} - ${colorStatus} ${ms.toFixed(1)}ms ${dim(`from ${ip}`)}`
    );
    if (bodyPreview) {
      console.log(dim(`[${id}] body: ${bodyPreview}`));
    }
  });

  next();
});

// CRUD Routes

// Create a document
app.post("/create", async (req, res) => {
  try {
    const { collection, id, data } = req.body;
    if (!collection || !id || typeof data !== "object") {
      return res.status(400).send({ error: "Invalid payload" });
    }
    await db.collection(collection).doc(id).set(data);
    res.status(201).send({ message: "Document created successfully" });
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});

// Read a document
app.get("/read/:collection/:id", async (req, res) => {
  try {
    const { collection, id } = req.params;
    const doc = await db.collection(collection).doc(id).get();
    if (!doc.exists) {
      return res.status(404).send({ message: "Document not found" });
    }
    res.status(200).send(doc.data());
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});

// Update a document
app.put("/update", async (req, res) => {
  try {
    const { collection, id, data } = req.body;
    if (!collection || !id || typeof data !== "object") {
      return res.status(400).send({ error: "Invalid payload" });
    }
    await db.collection(collection).doc(id).update(data);
    res.status(200).send({ message: "Document updated successfully" });
  } catch (error) {
    if (error.code === "not-found") {
      return res.status(404).send({ error: "Document not found" });
    }
    res.status(500).send({ error: error.message });
  }
});

// Delete a document
app.delete("/delete/:collection/:id", async (req, res) => {
  try {
    const { collection, id } = req.params;
    await db.collection(collection).doc(id).delete();
    res.status(200).send({ message: "Document deleted successfully" });
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});

// Simple healthcheck
app.get("/_health", (req, res) => res.status(200).send({ ok: true }));

// Start the server
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
