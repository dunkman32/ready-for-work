import { type PluginButtonContentProps, useRpc, useSettings } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/react-native";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  KEEP_AWAKE_MODES,
  keepAwakeSettings,
  type KeepAwakeMode,
  type KeepAwakeSettings,
} from "../shared/settings.js";
import { statusRpc } from "../shared/status.js";
import { MODE_PRESENTATION } from "./modes.js";
import { SudoersInfo } from "./sudoers-info.js";

const SEGMENT_LABELS: Record<KeepAwakeMode, string> = {
  off: "Off",
  auto: "Working",
  always: "Always",
};

type Theme = PluginButtonContentProps["theme"];

export function KeepAwakeModePopover({ theme, layout }: PluginButtonContentProps) {
  const settings = useSettings(keepAwakeSettings);
  const ready = settings.status === "ready";
  const values = ready ? settings.values : null;
  const hasCustomCommand = (values?.customCommand ?? "") !== "";
  const readStatus = useRpc(statusRpc);
  const status = useQuery({
    queryKey: ["keep-awake", "status"],
    queryFn: () => readStatus({}),
    refetchInterval: 3_000,
  });
  const notMac = status.data !== undefined && status.data.platform !== "darwin";
  const ruleMissing = status.data?.lidRuleInstalled === false;
  const [showSudoers, setShowSudoers] = useState(false);
  const mode = values?.mode ?? "auto";
  const busy = !ready || settings.saving;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        root: { width: layout.compact ? undefined : 340, gap: 12, padding: 4 },
        header: { flexDirection: "row", alignItems: "center", gap: 10 },
        headerIcon: {
          width: 30,
          height: 30,
          borderRadius: 9,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.colors.surface2,
        },
        title: { flex: 1, color: theme.colors.foreground, fontSize: 15, fontWeight: "600" },
        pill: {
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingVertical: 4,
          paddingHorizontal: 10,
          borderRadius: 999,
          backgroundColor: theme.colors.surface2,
        },
        dot: { width: 7, height: 7, borderRadius: 4 },
        pillText: { color: theme.colors.foreground, fontSize: 11.5 },
        segmented: {
          flexDirection: "row",
          padding: 3,
          gap: 3,
          borderRadius: 11,
          backgroundColor: theme.colors.surface2,
        },
        segment: {
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          paddingVertical: 7,
          borderRadius: 8,
        },
        segmentSelected: { backgroundColor: theme.colors.accent },
        segmentPressed: { opacity: 0.7 },
        segmentLabel: { color: theme.colors.foregroundMuted, fontSize: 12.5, fontWeight: "500" },
        segmentLabelSelected: { color: theme.colors.accentForeground },
        modeHint: { color: theme.colors.foregroundMuted, fontSize: 12, lineHeight: 17, marginTop: -4 },
        card: { borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border },
        separator: { height: 1, marginLeft: 52, backgroundColor: theme.colors.border },
        error: {
          paddingVertical: 8,
          paddingHorizontal: 10,
          borderRadius: 8,
          borderLeftWidth: 3,
          borderLeftColor: theme.colors.statusDanger,
          backgroundColor: theme.colors.surface2,
        },
        errorText: { color: theme.colors.statusDanger, fontSize: 12 },
      }),
    [theme, layout.compact],
  );

  const write = async (patch: Partial<KeepAwakeSettings>): Promise<boolean> => {
    if (settings.status !== "ready") {
      return false;
    }
    return settings.save({ ...settings.values, ...patch }, settings.revision);
  };

  const holding = status.data?.holding === true;
  const holdReason = status.data?.holdReason ?? null;
  const errors = [status.data?.lidError ?? null, settings.saveError].filter(
    (error): error is string => error !== null,
  );

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <Icon name={MODE_PRESENTATION[mode].icon} size={16} color={theme.colors.accent} />
        </View>
        <Text style={styles.title}>Ready for work</Text>
        <View style={styles.pill}>
          <View
            style={[
              styles.dot,
              { backgroundColor: holding ? theme.colors.statusSuccess : theme.colors.foregroundMuted },
            ]}
          />
          <Text style={styles.pillText}>
            {holding ? (holdReason === null ? "Awake" : `Awake · ${holdReason}`) : "Idle"}
          </Text>
        </View>
      </View>

      <View style={styles.segmented}>
        {KEEP_AWAKE_MODES.map((option) => {
          const selected = mode === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={MODE_PRESENTATION[option].label}
              accessibilityHint={MODE_PRESENTATION[option].hint}
              disabled={busy}
              onPress={() => {
                if (!selected) void write({ mode: option });
              }}
              style={({ pressed }) => [
                styles.segment,
                selected && styles.segmentSelected,
                pressed && !selected && styles.segmentPressed,
              ]}
            >
              <Icon
                name={MODE_PRESENTATION[option].icon}
                size={14}
                color={selected ? theme.colors.accentForeground : theme.colors.foregroundMuted}
              />
              <Text style={[styles.segmentLabel, selected && styles.segmentLabelSelected]}>
                {SEGMENT_LABELS[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.modeHint}>{MODE_PRESENTATION[mode].hint}</Text>

      <View style={styles.card}>
        <OptionRow
          theme={theme}
          icon="Monitor"
          label="Keep the display on"
          hint={hasCustomCommand ? "Custom command set" : undefined}
          value={values?.keepDisplayAwake ?? false}
          onValueChange={(next) => void write({ keepDisplayAwake: next })}
          disabled={busy || hasCustomCommand}
        />
        <View style={styles.separator} />
        <OptionRow
          theme={theme}
          icon="Laptop"
          label="Stay awake with lid closed"
          hint={notMac ? "macOS only" : ruleMissing ? "Setup needed" : undefined}
          value={values?.keepAwakeWithLidClosed ?? false}
          onValueChange={(next) => {
            if (next && ruleMissing) {
              setShowSudoers(true);
              return;
            }
            void write({ keepAwakeWithLidClosed: next });
          }}
          disabled={busy || notMac}
          accessory={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sudoers rule"
              accessibilityState={{ expanded: showSudoers }}
              hitSlop={8}
              onPress={() => setShowSudoers((shown) => !shown)}
            >
              <Icon
                name="Info"
                size={15}
                color={showSudoers ? theme.colors.accent : theme.colors.foregroundMuted}
              />
            </Pressable>
          }
        />
      </View>

      {showSudoers ? <SudoersInfo theme={theme} setupNeeded={ruleMissing} /> : null}

      {errors.map((error) => (
        <View key={error} style={styles.error}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ))}
    </View>
  );
}

function OptionRow({
  theme,
  icon,
  label,
  hint,
  value,
  onValueChange,
  disabled,
  accessory,
}: {
  theme: Theme;
  icon: string;
  label: string;
  hint?: string;
  value: boolean;
  onValueChange(next: boolean): void;
  disabled: boolean;
  accessory?: ReactNode;
}) {
  const styles = useMemo(
    () =>
      StyleSheet.create({
        row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 12 },
        iconTile: {
          width: 28,
          height: 28,
          borderRadius: 8,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.colors.surface2,
        },
        text: { flex: 1, gap: 2 },
        labelLine: { flexDirection: "row", alignItems: "center", gap: 6 },
        label: { color: theme.colors.foreground, fontSize: 13.5 },
        hint: { color: theme.colors.foregroundMuted, fontSize: 11.5 },
        track: { width: 40, height: 24, padding: 3, borderRadius: 12, justifyContent: "center" },
        thumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: theme.colors.accentForeground },
      }),
    [theme],
  );

  return (
    <View style={styles.row}>
      <View style={styles.iconTile}>
        <Icon name={icon} size={15} color={theme.colors.foregroundMuted} />
      </View>
      <View style={styles.text}>
        <View style={styles.labelLine}>
          <Text style={styles.label}>{label}</Text>
          {accessory}
        </View>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: value, disabled }}
        disabled={disabled}
        onPress={() => onValueChange(!value)}
        style={[
          styles.track,
          {
            alignItems: value ? "flex-end" : "flex-start",
            backgroundColor: value ? theme.colors.accent : theme.colors.border,
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        <View style={styles.thumb} />
      </Pressable>
    </View>
  );
}
