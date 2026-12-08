Ready for work stops the computer running the Paseo daemon from sleeping while agents work. On macOS it can also keep a MacBook awake with the lid closed. It prevents sleep but can't wake a machine that is already asleep.

Each workspace header gets a button with three modes: **While an agent is working** (the default), **Always** and **Off**. The mode applies to the whole host and is shared by every client. In auto mode the hold ends a minute after the last agent or subagent finishes. The Command Center offers the same choices, and the settings screen shows whether a hold is active and the command in use.

## Lid closed

**Stay awake with lid closed** is a macOS option, off by default. While the plugin holds the host awake, it runs `pmset disablesleep 1`, and it runs `pmset disablesleep 0` when the hold ends. `caffeinate` alone can't override lid-close sleep.

Setup: `pmset` needs root, so the option needs a sudoers rule that allows only these two commands without a password. The info button next to the option shows the commands to install, show and remove the rule, and to check the current state. Without the rule, turning the option on opens these steps instead. Turn the option off before you remove the rule; without the rule the plugin can't turn sleep back on.

If the plugin process stops without cleanup, a watchdog process turns sleep back on within 5 seconds. While the option is active the Mac doesn't sleep in a bag either.

## Other platforms

On macOS and Windows you can also keep the display on. On Linux the plugin needs systemd and keeps only the system awake: it takes a systemd idle lock and, in a GNOME session, a GNOME suspend inhibitor. On other platforms, set a custom command. It replaces the built-in hold, runs directly without a shell, must keep running for as long as the hold should last, and inherits the daemon's environment.

## Data and permissions

The plugin watches agent and subagent activity on the daemon, keeps its options in host-scoped settings, and runs local power-management commands: `caffeinate` and `pmset` through `sudo -n` on macOS, `systemd-inhibit`, `gnome-session-inhibit` and `gdbus` on Linux, and PowerShell on Windows. Right after a reload it may also run the local Paseo command line to list running agents. It doesn't contact any external service, and no account is needed.

## Limits

- A pending permission prompt doesn't end a turn, so the host stays awake while the prompt waits.
- Background shell commands, schedules and heartbeats aren't visible to the plugin. Use **Always** if you rely on them to run unattended.
- Subagents are covered only for providers that report them to Paseo.
- In auto mode, lid-close sleep can come back up to a minute after the regular hold ends.
- The hold is host-wide; there are no per-workspace or per-provider filters.
- On Linux, GNOME's auto-suspend at the login screen, with nobody signed in, can't be held, and XFCE and Cinnamon auto-suspend isn't held yet.

Based on Keep Awake by Hicham Boushaba. Requires Paseo 0.11.0 or later.
