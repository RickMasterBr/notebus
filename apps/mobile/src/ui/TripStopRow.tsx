import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { AHEAD_TIME_WIDTH } from "../data/aheadText";
import { minTouch, space, type, useTheme } from "../theme";
import { TargetGlyph } from "./Glyphs";
import { pressedStyle } from "./pressed";
import { STACK_FONT_SCALE } from "./stackFontScale";

const TIME_WIDTH = AHEAD_TIME_WIDTH;
const DOT_COLUMN = 20;
const GAP = 12;

export interface TripStopRowProps {
  name: string;
  time?: string | null;
  approximate?: boolean;
  passLabel?: string | null;
  externalId?: string | null;
  lineColor: string;
  highlighted?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
  accessibilityLabel?: string;
  onPress?: () => void;
}

export function TripStopRow({
  name,
  time,
  approximate = false,
  passLabel,
  externalId,
  lineColor,
  highlighted = false,
  isFirst = false,
  isLast = false,
  accessibilityLabel,
  onPress,
}: TripStopRowProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_FONT_SCALE;

  const formattedTime = time ? (approximate ? `~${time}` : time) : "";
  const subtitle = [passLabel, externalId].filter(Boolean).join(" · ");

  const timeNode = (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.85}
      style={[
        type.timeMd,
        styles.time,
        { color: colors.text, fontWeight: highlighted ? "700" : "500" },
      ]}
    >
      {formattedTime}
    </Text>
  );

  const dotNode = (
    <View
      style={styles.dotColumn}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {!isFirst && (
        <View style={[styles.railTop, { backgroundColor: lineColor }]} />
      )}
      {!isLast && (
        <View style={[styles.railBottom, { backgroundColor: lineColor }]} />
      )}
      <View
        style={[
          styles.dot,
          {
            backgroundColor: highlighted ? colors.accent : colors.surface,
            borderColor: highlighted ? colors.accent : lineColor,
          },
        ]}
      />
    </View>
  );

  const nameRow = (
    <View style={styles.nameRow}>
      {highlighted ? <TargetGlyph color={colors.accent} size={16} /> : null}
      <Text
        style={[
          styles.name,
          { color: colors.text, fontWeight: highlighted ? "600" : "400" },
        ]}
      >
        {name}
      </Text>
    </View>
  );

  const subtitleNode = subtitle ? (
    <Text style={[type.caption, { color: colors.textSecondary }]}>
      {subtitle}
    </Text>
  ) : null;

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressedStyle(pressed)]}
    >
      {stacked ? (
        <>
          {dotNode}
          <View style={styles.stackedText}>
            {timeNode}
            {nameRow}
            {subtitleNode}
          </View>
        </>
      ) : (
        <>
          {timeNode}
          {dotNode}
          <View style={styles.stackedText}>
            {nameRow}
            {subtitleNode}
          </View>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: GAP,
    minHeight: minTouch,
  },
  time: {
    width: TIME_WIDTH,
  },
  dotColumn: {
    width: DOT_COLUMN,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  railTop: {
    position: "absolute",
    top: 0,
    bottom: "50%",
    width: 4,
    borderRadius: 2,
  },
  railBottom: {
    position: "absolute",
    top: "50%",
    bottom: 0,
    width: 4,
    borderRadius: 2,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  name: {
    flex: 1,
    fontSize: 15,
  },
  stackedText: {
    flex: 1,
    gap: 2,
  },
});
