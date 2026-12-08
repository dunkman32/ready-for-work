import type { PluginButtonContentProps } from "@getpaseo/plugin/client";
import { copyText, Icon, useToast } from "@getpaseo/plugin/client/react-native";
import { useEffect, useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

const RULE_PATH = "/etc/sudoers.d/lid-awake";

const COMMANDS: readonly {
  id: string;
  label: string;
  command: string;
  hint?: string;
  note?: string;
}[] = [
  {
    id: "install",
    label: "Install rule",
    command:
      'f=$(mktemp) && echo "$USER ALL=(root) NOPASSWD: /usr/bin/pmset -a disablesleep 0, /usr/bin/pmset -a disablesleep 1" > "$f"' +
      ` && visudo -cf "$f" && sudo install -m 0440 -o root -g wheel "$f" ${RULE_PATH}; rm -f "$f"`,
  },
  { id: "show", label: "Show rule", command: `sudo cat ${RULE_PATH}` },
  {
    id: "check",
    label: "Check state",
    hint: "1 = awake with lid closed",
    command: "pmset -g | grep SleepDisabled",
  },
  {
    id: "remove",
    label: "Remove rule",
    note: "Turn the switch off first.",
    command: `sudo rm ${RULE_PATH}`,
  },
];

const MONO = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "ui-monospace, SFMono-Regular, Menlo, monospace",
});

export function SudoersInfo({
  theme,
  setupNeeded,
}: Pick<PluginButtonContentProps, "theme"> & { setupNeeded: boolean }) {
  const toast = useToast();
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), 1_500);
    return () => clearTimeout(timer);
  }, [copied]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        panel: {
          gap: 10,
          padding: 12,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: theme.colors.border,
        },
        panelSetup: { borderColor: theme.colors.accent },
        callout: { color: theme.colors.foreground, fontSize: 12.5, lineHeight: 18 },
        title: { color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "600", letterSpacing: 0.4 },
        item: { gap: 4 },
        itemHeader: { flexDirection: "row", alignItems: "baseline", gap: 6 },
        label: { color: theme.colors.foreground, fontSize: 12.5, fontWeight: "500" },
        note: { color: theme.colors.statusWarning, fontSize: 11 },
        hint: { color: theme.colors.foregroundMuted, fontSize: 11 },
        code: {
          flexDirection: "row",
          alignItems: "flex-start",
          gap: 8,
          paddingVertical: 8,
          paddingLeft: 10,
          paddingRight: 6,
          borderRadius: 8,
          backgroundColor: theme.colors.surface2,
        },
        codeText: { flex: 1, color: theme.colors.foreground, fontFamily: MONO, fontSize: 11, lineHeight: 16 },
        copy: { padding: 4, borderRadius: 6 },
        copyPressed: { backgroundColor: theme.colors.surface1 },
      }),
    [theme],
  );

  return (
    <View style={[styles.panel, setupNeeded && styles.panelSetup]}>
      {setupNeeded ? (
        <Text style={styles.callout}>Run Install rule in Terminal, then turn the switch on.</Text>
      ) : null}
      <Text style={styles.title}>RUN IN TERMINAL</Text>
      {COMMANDS.map((item) => {
        const done = copied === item.id;
        return (
          <View key={item.id} style={styles.item}>
            <View style={styles.itemHeader}>
              <Text style={styles.label}>{item.label}</Text>
              {item.hint ? <Text style={styles.hint}>{item.hint}</Text> : null}
              {item.note ? <Text style={styles.note}>{item.note}</Text> : null}
            </View>
            <View style={styles.code}>
              <Text selectable style={styles.codeText}>
                {item.command}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Copy: ${item.label}`}
                hitSlop={8}
                onPress={() => {
                  copyText(item.command).then(
                    () => setCopied(item.id),
                    () => toast.error("Copy failed"),
                  );
                }}
                style={({ pressed }) => [styles.copy, pressed && styles.copyPressed]}
              >
                <Icon
                  name={done ? "Check" : "Copy"}
                  size={14}
                  color={done ? theme.colors.statusSuccess : theme.colors.foregroundMuted}
                />
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}
