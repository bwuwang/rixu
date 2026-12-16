import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AppError, createInitialState, upgradeWorkspace } from "./domain.mjs";

export function hashRequest(input) {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

export function openStore(path) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id = 1), content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS receipts (id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, result TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS model_credential (id INTEGER PRIMARY KEY CHECK(id = 1), ciphertext BLOB NOT NULL);
    UPDATE receipts SET result = '{"legacyAssistant":true}'
      WHERE json_type(result, '$.reply') = 'text' AND json_type(result, '$.proposals') = 'array';
  `);
  if (path !== ":memory:") db.exec("PRAGMA journal_mode = WAL;");
  const get = db.prepare("SELECT content FROM workspace WHERE id = 1");
  const initialize = db.prepare("INSERT OR IGNORE INTO workspace VALUES (1, ?)");
  const write = db.prepare("UPDATE workspace SET content = ? WHERE id = 1");
  const readReceipt = db.prepare("SELECT fingerprint, result FROM receipts WHERE id = ?");
  const insertReceipt = db.prepare("INSERT INTO receipts VALUES (?, ?, ?)");
  const getCredential = db.prepare("SELECT ciphertext FROM model_credential WHERE id = 1");
  const putCredential = db.prepare(`
    INSERT INTO model_credential (id, ciphertext) VALUES (1, ?)
    ON CONFLICT(id) DO UPDATE SET ciphertext = excluded.ciphertext
  `);
  const deleteCredential = db.prepare("DELETE FROM model_credential WHERE id = 1");

  function snapshot(day) {
    let row = get.get();
    if (!row) {
      initialize.run(JSON.stringify(createInitialState(day)));
      row = get.get();
    }
    return upgradeWorkspace(JSON.parse(row.content));
  }

  function receipt(id, fingerprint) {
    if (!id) return null;
    const row = readReceipt.get(id);
    if (!row) return null;
    if (row.fingerprint !== fingerprint) throw new AppError("这次请求与原操作不一致。", 409);
    return JSON.parse(row.result);
  }

  function mutate(day, id, fingerprint, handler) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const state = snapshot(day);
      const previous = receipt(id, fingerprint);
      if (previous !== null) {
        db.exec("COMMIT");
        return { state, result: previous };
      }
      const result = handler(state) || {};
      state.version += 1;
      write.run(JSON.stringify(state));
      if (id) insertReceipt.run(id, fingerprint, JSON.stringify(result));
      db.exec("COMMIT");
      return { state, result };
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  return {
    snapshot, receipt, mutate,
    hasAssistantReceipt(id) {
      const row=readReceipt.get(id);
      if(!row)return false;
      const value=JSON.parse(row.result);
      return typeof value.messageId==="string"||value.legacyAssistant===true;
    },
    readCredential: () => getCredential.get()?.ciphertext,
    writeCredential: (ciphertext) => putCredential.run(ciphertext),
    clearCredential: () => deleteCredential.run(),
    close: () => db.close(),
  };
}
