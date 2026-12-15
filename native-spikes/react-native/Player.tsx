import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from "react-native";
import { GRID_SYMBOLS } from "../../app/src/game/engine";
import { solved } from "../../app/src/game/session";
import type { ProbePlatform } from "./native-platform";
import { decodeProgress, play, start, type Move, type ProbeTheme, type ProbeVariant, type Progress } from "./player-state";

const themes = {
  "rounded-dark": {
    name: "Web 2.0 Dark", background: "#102534", surface: "#0c1c28", text: "#f6f9ff",
    quiet: "#b8c6d4", selected: "#661cc4", accent: "#fc34d4", ink: "#10121f",
    edge: "#82b7e3", error: "#ff899f", top: "#527798", depth: "#08131b",
    regions: ["#114273", "#245c42", "#0b6b64", "#5d5931", "#5e2b42", "#3a6b22", "#604124", "#095371", "#5f305e"],
  },
  "comic-dark": {
    name: "Comic Dark", background: "#20201f", surface: "#343431", text: "#f1ffac",
    quiet: "#d6d9c3", selected: "#343431", accent: "#ffdc46", ink: "#171717",
    edge: "#d6d9c3", error: "#ffb3b7", top: "#171717", depth: "#df3328",
    regions: ["#294354", "#473b23", "#413048", "#244944", "#492a37", "#304229", "#3e3556", "#4c3022", "#2d3e47"],
  },
};

const hues = [
  ["▲", "red triangle", "#ff7a80"], ["●", "orange circle", "#ffad6d"],
  ["■", "gold square", "#ffe271"], ["◆", "green diamond", "#91e485"],
  ["✚", "teal cross", "#72e5d0"], ["★", "blue star", "#88cdff"],
  ["☾", "indigo crescent", "#bcb1ff"], ["♥", "magenta heart", "#f4adff"],
  ["⬢", "pink hexagon", "#ffa7cd"],
] as const;

function Burst() {
  return (
    <View pointerEvents="none" style={styles.burst}>
      {[0, 30, 60, 90, 120, 150].map((angle) => (
        <View key={angle} style={[styles.spike, { transform: [{ rotate: `${angle}deg` }] }]} />
      ))}
    </View>
  );
}

export function Player({ platform, logo }: { platform: ProbePlatform; logo: ImageSourcePropType }) {
  const { width } = useWindowDimensions();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [variant, setVariant] = useState<ProbeVariant>("jigsaw");
  const [theme, setTheme] = useState<ProbeTheme>("rounded-dark");
  const [selected, setSelected] = useState<number | null>(null);
  const [note, setNote] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const [shareText, setShareText] = useState("");
  const palette = themes[theme];
  const comic = theme === "comic-dark";
  const boardSize = Math.min(450, Math.max(0, Math.floor((width - 32) / 9) * 9));
  const initial = useMemo(() => start(variant), [variant]);
  const session = useMemo(() => progress?.[variant].reduce(play, initial) ?? initial, [initial, progress, variant]);
  const { values, notes, puzzle, checked } = session;
  const complete = solved(session);
  const selectedValue = selected === null ? 0 : values[selected];
  const editable = progress !== null && selected !== null && !puzzle.givens[selected] && !complete;
  const cellSize = boardSize / 9;

  useEffect(() => {
    let active = true;
    platform.load().then((raw) => {
      if (active) setProgress(decodeProgress(raw));
    }).catch(() => {
      if (active) setStorageError("Progress could not be loaded. Reload to try again.");
    });
    return () => { active = false; };
  }, [platform]);

  useEffect(() => {
    if (!progress) return;
    let active = true;
    platform.save(JSON.stringify(progress)).then(() => {
      if (active) setStorageError("");
    }).catch(() => {
      if (active) setStorageError("Progress could not be saved.");
    });
    return () => { active = false; };
  }, [platform, progress]);

  function apply(move: Move) {
    setProgress((current) => {
      if (!current) return current;
      const moves = current[variant];
      const before = moves.reduce(play, initial);
      return before === play(before, move) ? current : { ...current, [variant]: [...moves, move] };
    });
  }

  function switchVariant(next: ProbeVariant) {
    setVariant(next);
    setSelected(null);
    setShareStatus("");
    setShareText("");
  }

  async function share() {
    const message = `I’m trying the *doku ${variant === "jigsaw" ? "jigsadoku" : "huedoku"} renderer.`;
    setShareText("");
    setShareStatus("");
    try {
      const result = await platform.share(message);
      setShareStatus(result === "copied" ? "Copied to clipboard." : "");
    } catch {
      setShareText(message);
      setShareStatus("Select the text to copy it.");
    }
  }

  const control = (label: string, action: () => void, options: { active?: boolean; disabled?: boolean } = {}) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityState={{ disabled: options.disabled, selected: options.active }}
      aria-pressed={options.active}
      disabled={options.disabled}
      onPress={action}
      style={({ pressed }) => [
        styles.control, {
          backgroundColor: options.active ? palette.accent : palette.surface,
          borderRadius: comic ? 3 : 16, borderColor: palette.top,
          borderBottomColor: palette.depth, opacity: options.disabled ? 0.55 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <Text style={{ color: options.active ? palette.ink : palette.text, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );

  const displayValue = (value: number) => variant === "hue" ? hues[value - 1][0] : String(value);
  const nameValue = (value: number) => variant === "hue" ? hues[value - 1][1] : String(value);

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.page}>
      <View style={[styles.content, { width: boardSize }]}>
        <View style={styles.header}>
          <View accessible accessibilityRole="header" accessibilityLabel="*doku">
            <Image source={logo} resizeMode="contain" style={styles.logo} />
          </View>
          <Text style={{ color: palette.quiet }}>Renderer proof</Text>
        </View>
        <View style={styles.controls}>
          {control("jigsadoku", () => switchVariant("jigsaw"), { active: variant === "jigsaw" })}
          {control("huedoku", () => switchVariant("hue"), { active: variant === "hue" })}
          {control(palette.name, () => setTheme(comic ? "rounded-dark" : "comic-dark"))}
        </View>
        <View style={[styles.board, { borderRadius: comic ? 4 : 14, backgroundColor: palette.depth }]}>
          {Array.from({ length: 9 }, (_, row) => (
            <View key={row} style={styles.row}>
              {values.slice(row * 9, row * 9 + 9).map((value, col) => {
                const index = row * 9 + col;
                const region = puzzle.regions[index];
                const selectedCell = selected === index;
                const given = Boolean(puzzle.givens[index]);
                const matching = value > 0 && value === selectedValue;
                const error = checked?.includes(index) ?? false;
                const accent = selectedCell || matching;
                const names = notes[index].map(nameValue);
                const description = value ? nameValue(value) : names.length ? `notes ${names.join(", ")}` : "empty";
                const color = error ? palette.error : accent && comic && value ? palette.ink
                  : variant === "hue" && value ? hues[value - 1][2]
                    : given ? palette.quiet : palette.text;
                const verticalEdge = col === 8 || puzzle.regions[index + 1] !== region;
                const horizontalEdge = row === 8 || puzzle.regions[index + 9] !== region;
                return (
                  <Pressable
                    key={index}
                    accessibilityRole="button"
                    accessibilityLabel={`Row ${row + 1}, column ${col + 1}, region ${region + 1}, ${description}${given ? ", given" : ""}${error ? ", incorrect" : ""}`}
                    accessibilityState={{ selected: selectedCell }}
                    aria-pressed={selectedCell}
                    onPress={() => setSelected(index)}
                    style={[
                      styles.cell,
                      { width: cellSize, height: cellSize, borderStyle: "solid",
                        backgroundColor: error ? palette.surface : accent ? palette.selected : palette.regions[region],
                        borderTopColor: row === 0 ? palette.edge : palette.top,
                        borderRightColor: verticalEdge ? palette.edge : palette.background,
                        borderBottomColor: horizontalEdge ? palette.edge : palette.depth,
                        borderLeftColor: col === 0 ? palette.edge : palette.background,
                        borderRightWidth: verticalEdge ? 2 : 1, borderBottomWidth: horizontalEdge ? 2 : 1,
                        borderTopWidth: row === 0 ? 2 : 1, borderLeftWidth: col === 0 ? 2 : 0,
                        borderRadius: comic ? 1 : 4,
                      },
                      selectedCell && { borderColor: palette.accent, borderWidth: 2 },
                    ]}
                  >
                    {comic && accent && value > 0 && !error && <Burst />}
                    {value > 0 ? (
                      <Text allowFontScaling={false} style={{ color, fontSize: cellSize * 0.49, fontWeight: given ? "600" : "900" }}>
                        {displayValue(value)}
                      </Text>
                    ) : (
                      <View style={styles.notes}>
                        {GRID_SYMBOLS.map((symbol) => (
                          <Text key={symbol} allowFontScaling={false} style={[styles.note, { fontSize: cellSize * 0.22, lineHeight: cellSize * 0.27, color: variant === "hue" && !selectedCell ? hues[symbol - 1][2] : palette.text }]}>
                            {notes[index].includes(symbol) ? displayValue(symbol) : ""}
                          </Text>
                        ))}
                      </View>
                    )}
                    {error && <Text allowFontScaling={false} style={[styles.error, { color: palette.error }]}>!</Text>}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <View style={styles.keypad}>
          {GRID_SYMBOLS.map((value) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Enter ${nameValue(value)}`}
              accessibilityState={{ disabled: !editable }}
              disabled={!editable}
              key={value}
              onPress={() => selected !== null && apply({ kind: "enter", cell: selected, value, note })}
              style={[styles.key, { minHeight: 42, backgroundColor: palette.surface, borderColor: palette.top, borderBottomColor: palette.depth, borderRadius: comic ? 2 : 9, opacity: editable ? 1 : 0.55 }]}
            >
              {comic && selectedValue === value && <Burst />}
              <Text style={{ color: comic && selectedValue === value ? palette.ink : variant === "hue" ? hues[value - 1][2] : palette.text, fontWeight: "900", fontSize: 17 }}>{displayValue(value)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.controls}>
          {control("Notes", () => setNote(!note), { active: note })}
          {control("Erase", () => selected !== null && apply({ kind: "erase", cell: selected, note }), { disabled: !editable })}
          {control("Undo", () => apply({ kind: "undo" }), { disabled: !session.past.length || complete })}
          {control("Check", () => apply({ kind: "check" }), { disabled: !progress || complete })}
          {control("Share", share)}
        </View>
        <Text accessibilityLiveRegion="polite" style={{ color: storageError ? palette.error : palette.quiet }}>
          {storageError || shareStatus || (complete ? "Puzzle complete." : selected !== null && puzzle.givens[selected] ? "Given cells are locked." : "Select a cell to play.")}
        </Text>
        {shareText && <Text selectable style={{ color: palette.text }}>{shareText}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: "center", paddingVertical: 20, paddingHorizontal: 16 },
  content: { gap: 14 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  logo: { width: 120, height: 60 },
  controls: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  control: { minHeight: 44, paddingHorizontal: 10, justifyContent: "center", borderWidth: 1, borderBottomWidth: 3 },
  board: { overflow: "hidden" },
  row: { flexDirection: "row" },
  cell: { alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden" },
  notes: { flexDirection: "row", flexWrap: "wrap", width: "100%" },
  note: { width: "33.33%", textAlign: "center", fontWeight: "700" },
  error: { position: "absolute", top: 0, right: 3, fontWeight: "900", fontSize: 10 },
  keypad: { flexDirection: "row", gap: 2 },
  key: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderBottomWidth: 3 },
  burst: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  spike: { position: "absolute", width: "75%", height: "42%", backgroundColor: "#ffdc46", borderRadius: 2 },
});
