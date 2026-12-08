import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const PMSET = "/usr/bin/pmset";
const SUDO = "/usr/bin/sudo";

// Detached so it outlives the plugin: if the plugin dies while holding, lid-close sleep comes back.
const WATCHDOG = `while kill -0 $PPID 2>/dev/null; do sleep 5; done; exec ${SUDO} -n ${PMSET} -a disablesleep 0`;

export interface LidCommands {
  readSleepDisabled(): Promise<boolean>;
  writeSleepDisabled(disabled: boolean): Promise<void>;
  startWatchdog(): { kill(): boolean };
  canSetSleepDisabled(): Promise<boolean>;
}

export const pmsetCommands: LidCommands = {
  async readSleepDisabled() {
    const { stdout } = await execFileAsync(PMSET, ["-g"]);
    return /^\s*SleepDisabled\s+1\s*$/m.test(stdout);
  },
  async writeSleepDisabled(disabled) {
    await execFileAsync(SUDO, ["-n", PMSET, "-a", "disablesleep", disabled ? "1" : "0"]);
  },
  startWatchdog() {
    const child = spawn("/bin/sh", ["-c", WATCHDOG], { detached: true, stdio: "ignore" });
    child.unref();
    return child;
  },
  async canSetSleepDisabled() {
    try {
      const { stdout } = await execFileAsync(SUDO, ["-n", "-l"]);
      return hasPasswordlessPmset(stdout);
    } catch {
      return false;
    }
  },
};

// `sudo -l <command>` also says yes for admins who need a password, so read the NOPASSWD entries.
// Without a terminal sudo wraps entries at 80 columns and indents the continuation by 8 spaces.
export function hasPasswordlessPmset(listing: string): boolean {
  return listing
    .replace(/\n {8,}/g, " ")
    .split("\n")
    .filter((line) => line.includes("NOPASSWD:"))
    .some(
      (line) =>
        /NOPASSWD:\s*ALL\s*$/.test(line) ||
        (line.includes(`${PMSET} -a disablesleep 0`) && line.includes(`${PMSET} -a disablesleep 1`)),
    );
}

export class LidGuard {
  private queue: Promise<void> = Promise.resolve();
  private watchdog: { kill(): boolean } | null = null;
  private lastError: string | null = null;

  constructor(private readonly commands: LidCommands = pmsetCommands) {}

  get holding(): boolean {
    return this.watchdog !== null;
  }

  get error(): string | null {
    return this.lastError;
  }

  ruleInstalled(): Promise<boolean> {
    return this.commands.canSetSleepDisabled();
  }

  sync(want: boolean): Promise<void> {
    this.queue = this.queue.then(() => this.apply(want));
    return this.queue;
  }

  private async apply(want: boolean): Promise<void> {
    try {
      if (want) {
        await this.hold();
      } else {
        await this.release();
      }
      this.lastError = null;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const next = message.includes("a password is required")
        ? "Missing sudoers rule for pmset"
        : message.trim();
      if (next !== this.lastError) {
        console.error(`[keep-awake] lid: ${message.trim()}`);
      }
      this.lastError = next;
    }
  }

  private async hold(): Promise<void> {
    if (!(await this.commands.readSleepDisabled())) {
      await this.commands.writeSleepDisabled(true);
    }
    this.watchdog ??= this.commands.startWatchdog();
  }

  private async release(): Promise<void> {
    const watchdog = this.watchdog;
    if (watchdog === null) {
      return;
    }
    if (await this.commands.readSleepDisabled()) {
      await this.commands.writeSleepDisabled(false);
    }
    watchdog.kill();
    this.watchdog = null;
  }
}
