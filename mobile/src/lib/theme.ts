export const colors = {
  paper: "#f4f3ef",
  card: "#ffffff",
  fill: "#ecebe6",
  ink: "#111315",
  ink2: "#3a3d42",
  muted: "#7a7d83",
  line: "#ebe8e1",
  lineStrong: "#d9d5cb",
  brand: "#0d6e4f",
  brandInk: "#0a5a41",
  brandSoft: "#e2f1ea",
  sun: "#f2b01e",
  sunSoft: "#fdf3d9",
  danger: "#c2410c",
  dangerSoft: "#fdebe2",
  info: "#1d5fbf",
  infoSoft: "#e5eefb",
};

export const radius = { sm: 12, md: 16, lg: 22, xl: 30 };

/** Soft, wide shadows: surfaces float instead of being outlined. */
export const shadow = {
  shadowColor: "#1b1d1a",
  shadowOpacity: 0.08,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 10 },
  elevation: 4,
};

export const type = {
  largeTitle: { fontSize: 34, fontWeight: "800" as const, letterSpacing: -1, color: colors.ink },
  title: { fontSize: 22, fontWeight: "800" as const, letterSpacing: -0.5, color: colors.ink },
  headline: { fontSize: 17, fontWeight: "700" as const, letterSpacing: -0.2, color: colors.ink },
  body: { fontSize: 16, color: colors.ink },
  caption: { fontSize: 13, color: colors.muted },
  overline: { fontSize: 12, fontWeight: "700" as const, letterSpacing: 0.6, color: colors.muted },
};
