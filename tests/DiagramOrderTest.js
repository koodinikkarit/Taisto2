import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  initializeDatabaseStorage, closeDatabaseStorage, createUser, updateUser, deleteUser,
  saveDatabase, saveListWeights, getListWeights
} from "../backend/storage/SqliteStorage";
import { dragWeights, sortItems } from "../js/listOrder";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taisto-diagram-order-"));
const sqlitePath = path.join(directory, "test.sqlite");
try {
  const snapshot = new DatabaseSync(sqlitePath);
  try {
    snapshot.exec(fs.readFileSync(path.resolve(__dirname, "../backend/storage/schema.sql"), "utf8"));
    snapshot.exec(`
      DROP TABLE list_weights;
      DELETE FROM schema_migrations WHERE version >= 16;
      CREATE TABLE diagram_orders (user_id INTEGER, environment_user TEXT, diagram_ids TEXT NOT NULL);
      INSERT INTO diagram_orders VALUES (NULL, 'operator', '["2", "1", "3"]');
    `);
  } finally { snapshot.close(); }
  initializeDatabaseStorage({ sqlitePath });

  const login = { username: "operator", password: "example-password", role: "user" };
  const environment = { source: "environment", username: "operator" };
  const admin = { source: "database", ...createUser({ ...login, username: "owner", role: "admin" }) };
  const user = { source: "database", ...createUser(login) };
  const screens = [{ id: "1", slug: "Ääni" }, { id: "2", slug: "Aula 10" },
    { id: "3", slug: "Åbo" }, { id: "4", slug: "aula 2" }, { id: "5", slug: "Ö" }];
  const ids = items => items.map(item => item.id);
  const ordered = sortItems(screens);
  assert.deepEqual(ids(ordered), ["4", "2", "3", "1", "5"]);
  assert.deepEqual(ids(screens), ["1", "2", "3", "4", "5"]);
  assert.deepEqual(ids(sortItems(screens, { 3: -1, 2: 2, 5: 2 })), ["2", "5", "4", "1", "3"]);
  const moved = dragWeights(ordered, 2, 0);
  assert.deepEqual(ids(sortItems(screens, moved)), ["3", "4", "2", "1", "5"]);
  saveListWeights(user, "diagrams", { 1: 4 });
  saveListWeights(user, "diagrams", moved);
  saveListWeights(user, "inputs", { 2: -5 });
  updateUser(user.id, { username: "renamed" });
  saveDatabase({ diagrams: { 1: { id: 1, slug: "A" }, 3: { id: 3, slug: "C" } } });
  closeDatabaseStorage();
  initializeDatabaseStorage({ sqlitePath });
  assert.deepEqual(getListWeights(admin), {});
  assert.deepEqual(getListWeights(environment), { diagrams: { 2: 3, 1: 2, 3: 1 } });
  assert.deepEqual(getListWeights(user), { diagrams: moved, inputs: { 2: -5 } });
  assert.throws(() => saveListWeights({ source: "anonymous" }, "diagrams", {}));
  const diagrams = [{ id: "1" }, { id: "3" }, { id: "6" }];
  assert.deepEqual(ids(sortItems(diagrams, getListWeights(user).diagrams)), ["3", "1", "6"]);
  saveListWeights(user, "diagrams", {});
  assert.deepEqual(getListWeights(user), { diagrams: {}, inputs: { 2: -5 } });
  deleteUser(user.id);
  assert.deepEqual(getListWeights(user), {});
  console.log("List priorities: Finnish sorting, drag, migration, isolation, restart and reset passed");
} finally {
  closeDatabaseStorage();
  fs.rmSync(directory, { recursive: true, force: true });
}
