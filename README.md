# Ready for work

A Paseo plugin that keeps the daemon host awake while agents work. On macOS it can also keep a MacBook awake with the lid closed.

Based on [Keep Awake](https://github.com/hichamboushaba/paseo-plugins/tree/main/keep-awake) by Hicham Boushaba (MIT). This fork adds the lid-closed option and a redesigned header popover.

Requires Paseo 0.11.0 or later.

## Install

```bash
paseo plugin install git:dunkman32/ready-for-work
paseo plugin ls ready-for-work
```

If the original Keep Awake plugin is installed, disable it first: `paseo plugin disable keep-awake`.

## Usage

Each workspace header gets a button. The popover has:

- **Mode:** Off, While an agent is working (default) or Always. Auto mode releases the hold a minute after the last agent or subagent finishes.
- **Keep the display on:** macOS and Windows.
- **Stay awake with lid closed:** macOS only. Needs the sudoers rule below.

The Command Center has the same mode actions. **Settings → Plugins → ready-for-work → Settings** shows the hold status, the command in use and a custom command field.

## Lid closed (macOS)

`caffeinate` can't stop lid-close sleep. With the option on, the plugin runs `sudo -n /usr/bin/pmset -a disablesleep 1` while it holds the host awake, and `disablesleep 0` when the hold ends.

Install the sudoers rule. It allows only these two commands without a password:

```bash
f=$(mktemp) && echo "$USER ALL=(root) NOPASSWD: /usr/bin/pmset -a disablesleep 0, /usr/bin/pmset -a disablesleep 1" > "$f" && visudo -cf "$f" && sudo install -m 0440 -o root -g wheel "$f" /etc/sudoers.d/lid-awake; rm -f "$f"
```

Show the rule:

```bash
sudo cat /etc/sudoers.d/lid-awake
```

Remove the rule. Turn the option off first, or sleep stays disabled:

```bash
sudo rm /etc/sudoers.d/lid-awake
```

Check the current state: `pmset -g | grep SleepDisabled` prints `1` while sleep is disabled.

If the plugin process dies without cleanup, a detached watchdog runs `disablesleep 0` within 5 seconds.

## Development

```bash
npm ci
npm run typecheck
npm test
paseo plugin install /absolute/path/to/ready-for-work
paseo plugin reload ready-for-work
```

## License

MIT. See [LICENSE](LICENSE).
