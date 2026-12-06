export type ThemePalette = {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  surface: string;
  surfaceMuted: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  border: string;
  destructive: string;
  brand: string;
  brandForeground: string;
  brandSoft: string;
  bubbleIn: string;
  bubbleInForeground: string;
  bubbleOut: string;
  bubbleOutForeground: string;
  wallpaperBg: string;
};

export const lightPalette: ThemePalette = {
  background: "#f8fafc",
  foreground: "#273a48",
  card: "#ffffff",
  cardForeground: "#273a48",
  surface: "#ffffff",
  surfaceMuted: "#f1f5f9",
  primary: "#bfd535",
  primaryForeground: "#273a48",
  secondary: "#273a48",
  secondaryForeground: "#f8fafc",
  muted: "#f1f5f9",
  mutedForeground: "#64748b",
  border: "#e5e7eb",
  destructive: "#dc2626",
  brand: "#bfd535",
  brandForeground: "#273a48",
  brandSoft: "#f2f8d4",
  bubbleIn: "#ffffff",
  bubbleInForeground: "#273a48",
  bubbleOut: "#e9f3c2",
  bubbleOutForeground: "#273a48",
  wallpaperBg: "#efeae2",
};

export const darkPalette: ThemePalette = {
  background: "#17232c",
  foreground: "#f8fafc",
  card: "#273a48",
  cardForeground: "#f8fafc",
  surface: "#273a48",
  surfaceMuted: "#1f2d37",
  primary: "#bfd535",
  primaryForeground: "#17232c",
  secondary: "#273a48",
  secondaryForeground: "#f8fafc",
  muted: "#1f2d37",
  mutedForeground: "#cbd5e1",
  border: "#3b4b58",
  destructive: "#f87171",
  brand: "#bfd535",
  brandForeground: "#17232c",
  brandSoft: "#2f3d21",
  bubbleIn: "#273a48",
  bubbleInForeground: "#f8fafc",
  bubbleOut: "#3a4a22",
  bubbleOutForeground: "#f8fafc",
  wallpaperBg: "#111b22",
};
