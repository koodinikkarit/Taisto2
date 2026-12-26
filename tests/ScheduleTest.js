import assert from "node:assert/strict";
import { mock } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scheduleJob, scheduleWeekly } from "../backend/schedule";

async function check() {
  process.env.TZ = "Europe/Helsinki";
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "taisto-schedule-"));
  const sunday = new Date(2026, 2, 22, 23, 59, 59);
  mock.timers.enable({ apis: ["Date", "setTimeout"], now: sunday.getTime() });
  const until = date => mock.timers.tick(date.getTime() - Date.now());
  try {
    let count = 0;
    const run = () => count++;
    assert.equal(scheduleJob("invalid", run), null);
    assert.equal(scheduleJob("0 ".repeat(600), run), null);
    assert.equal(scheduleWeekly({ hours: 0, minutes: 0 }, run), null);
    assert.equal(scheduleWeekly({ hours: 24, minutes: 0, monday: true }, run), null);
    assert.equal(scheduleWeekly({ hours: 0, minutes: -1, monday: true }, run), null);
    const midnight = scheduleWeekly({ hours: 0, minutes: 0, monday: true, sunday: true }, run);
    const everySecond = scheduleJob("* * * * * *", run);
    mock.timers.tick(1000);
    assert.equal(count, 2);
    midnight.cancel();
    everySecond.cancel();
    mock.timers.tick(1000);
    assert.equal(count, 2);

    // Use the persisted mock timer only. No network commands are sent.
    const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/mock-database.json"), "utf8"));
    assert.ok(Object.values(fixture.matrixs).every(matrix => matrix.mock));
    fixture.weeklyTimers[1].active = true;
    process.env.TAISTO_DATABASE_PATH = path.join(directory, "test.sqlite");
    process.env.TAISTO_JSON_DATABASE_PATH = path.join(directory, "test.json");
    process.env.TAISTO_PASSWORD = "temporary-test-password";
    fs.writeFileSync(process.env.TAISTO_JSON_DATABASE_PATH, JSON.stringify(fixture));
    const service = require("../backend/TaistoService");
    const mutations = require("../backend/graphql/WeeklyTimerMutations").default;
    const edit = changes => mutations.editWeeklyTimer.resolve(null, { id: "1", ...changes });
    const action = mock.method(service.db.weeklyTimerDefaultStates.get(1), "execute", () => {});
    until(new Date(2026, 2, 23, 9));
    assert.equal(action.mock.callCount(), 1);
    // The local time remains 09:00 across the switch to daylight saving.
    until(new Date(2026, 2, 30, 8, 59, 59));
    assert.equal(action.mock.callCount(), 1);
    mock.timers.tick(1000);
    assert.equal(action.mock.callCount(), 2);
    await edit({ active: false, minutes: 1 });
    mock.timers.tick(60000);
    assert.equal(action.mock.callCount(), 2);
    await edit({ active: true, minutes: 2 });
    await edit({ minutes: 3 });
    mock.timers.tick(60000);
    assert.equal(action.mock.callCount(), 2);
    mock.timers.tick(60000);
    assert.equal(action.mock.callCount(), 3);
    const cancel = mock.method(service.db.weeklyTimers.get(1), "cancelSchedule");
    await mutations.removeWeeklyTimer.resolve(null, { id: "1" });
    assert.equal(cancel.mock.callCount(), 1);
    assert.equal(service.db.weeklyTimers.size, 0);
    const yearly = scheduleJob("15 10 1 5 *", run);
    until(new Date(2026, 4, 1, 10, 14, 59));
    assert.equal(count, 2);
    mock.timers.tick(1000);
    assert.equal(count, 3);
    yearly.cancel();
    console.log("Cron, weekly timers, DST, edit, cancellation and deletion passed");
  } finally {
    mock.restoreAll();
    mock.timers.reset();
    require("../backend/storage/SqliteStorage").closeDatabaseStorage();
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
