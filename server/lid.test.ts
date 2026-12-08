import assert from "node:assert/strict";
import { test } from "node:test";
import { hasPasswordlessPmset, LidGuard, type LidCommands } from "./lid.js";

const LISTING_HEADER = "User alice may run the following commands on host:\n    (ALL) ALL\n";

test("the installed rule allows pmset without a password", () => {
  assert.equal(
    hasPasswordlessPmset(
      `${LISTING_HEADER}    (root) NOPASSWD: /usr/bin/pmset -a disablesleep 0, /usr/bin/pmset -a disablesleep 1\n`,
    ),
    true,
  );
});

test("the rule is found when sudo wraps it at 80 columns", () => {
  assert.equal(
    hasPasswordlessPmset(
      `${LISTING_HEADER}    (root) NOPASSWD: /usr/bin/pmset -a disablesleep 0, /usr/bin/pmset -a\n        disablesleep 1\n`,
    ),
    true,
  );
});

test("an admin entry that needs a password does not count as the rule", () => {
  assert.equal(hasPasswordlessPmset(LISTING_HEADER), false);
});

test("a NOPASSWD entry for another command does not count as the rule", () => {
  assert.equal(hasPasswordlessPmset(`${LISTING_HEADER}    (root) NOPASSWD: /usr/sbin/softwareupdate\n`), false);
});

test("passwordless sudo for everything also allows pmset", () => {
  assert.equal(hasPasswordlessPmset(`${LISTING_HEADER}    (ALL) NOPASSWD: ALL\n`), true);
});

function fakeCommands(
  options: { sleepDisabled?: boolean; writeError?: Error; ruleInstalled?: boolean } = {},
) {
  const state = { sleepDisabled: options.sleepDisabled ?? false };
  const writes: boolean[] = [];
  const watchdogs: { killed: boolean }[] = [];
  let reads = 0;
  const commands: LidCommands = {
    async readSleepDisabled() {
      reads++;
      return state.sleepDisabled;
    },
    async writeSleepDisabled(disabled) {
      if (options.writeError) throw options.writeError;
      writes.push(disabled);
      state.sleepDisabled = disabled;
    },
    startWatchdog() {
      const watchdog = { killed: false };
      watchdogs.push(watchdog);
      return {
        kill() {
          watchdog.killed = true;
          return true;
        },
      };
    },
    async canSetSleepDisabled() {
      return options.ruleInstalled ?? true;
    },
  };
  return { commands, state, writes, watchdogs, reads: () => reads };
}

test("ruleInstalled reports whether pmset may run without a password", async () => {
  assert.equal(await new LidGuard(fakeCommands({ ruleInstalled: false }).commands).ruleInstalled(), false);
  assert.equal(await new LidGuard(fakeCommands().commands).ruleInstalled(), true);
});

test("holding disables sleep once and starts one watchdog", async () => {
  const fake = fakeCommands();
  const lid = new LidGuard(fake.commands);
  await lid.sync(true);
  await lid.sync(true);
  assert.deepEqual(fake.writes, [true]);
  assert.equal(fake.watchdogs.length, 1);
  assert.equal(lid.holding, true);
});

test("releasing re-enables sleep and stops the watchdog", async () => {
  const fake = fakeCommands();
  const lid = new LidGuard(fake.commands);
  await lid.sync(true);
  await lid.sync(false);
  assert.deepEqual(fake.writes, [true, false]);
  assert.equal(fake.watchdogs[0]?.killed, true);
  assert.equal(lid.holding, false);
});

test("releasing without a hold leaves a sleep setting it never made alone", async () => {
  const fake = fakeCommands({ sleepDisabled: true });
  const lid = new LidGuard(fake.commands);
  await lid.sync(false);
  assert.deepEqual(fake.writes, []);
  assert.equal(fake.reads(), 0);
  assert.equal(fake.state.sleepDisabled, true);
});

test("a hold re-disables sleep that something else turned back on", async () => {
  const fake = fakeCommands();
  const lid = new LidGuard(fake.commands);
  await lid.sync(true);
  fake.state.sleepDisabled = false;
  await lid.sync(true);
  assert.deepEqual(fake.writes, [true, true]);
  assert.equal(fake.watchdogs.length, 1);
});

test("a missing sudoers rule is reported and nothing is held", async () => {
  const fake = fakeCommands({ writeError: new Error("Command failed\nsudo: a password is required") });
  const lid = new LidGuard(fake.commands);
  const logged: unknown[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => logged.push(args);
  try {
    await lid.sync(true);
    await lid.sync(true);
  } finally {
    console.error = original;
  }
  assert.equal(lid.error, "Missing sudoers rule for pmset");
  assert.equal(lid.holding, false);
  assert.equal(fake.watchdogs.length, 0);
  assert.equal(logged.length, 1);
});

test("turning the option off clears a failed hold's error", async () => {
  const fake = fakeCommands({ writeError: new Error("sudo: a password is required") });
  const lid = new LidGuard(fake.commands);
  const original = console.error;
  console.error = () => {};
  try {
    await lid.sync(true);
  } finally {
    console.error = original;
  }
  await lid.sync(false);
  assert.equal(lid.error, null);
});

test("calls run in order, so a release never lands after a later hold", async () => {
  const fake = fakeCommands();
  const lid = new LidGuard(fake.commands);
  void lid.sync(true);
  void lid.sync(false);
  await lid.sync(true);
  assert.deepEqual(fake.writes, [true, false, true]);
  assert.equal(fake.state.sleepDisabled, true);
  assert.equal(lid.holding, true);
});
