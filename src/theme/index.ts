export const theme = {
  colors: {
    background: '#0d0f12', // near-black background
    surface: '#16191f',    // muted surfaces
    surfaceMuted: '#1f242d',
    border: '#2a313d',
    accent: '#38bdf8',     // vibrant field-note accent
    accentMuted: '#0e7490',
    text: '#f1f5f9',       // text
    textSubtle: '#94a3b8', // subtle text
    textMuted: '#64748b',
    danger: '#ef4444',     // danger
    success: '#10b981',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
  },
  radii: {
    xs: 4,
    sm: 6,
    md: 10,
    lg: 16,
    full: 9999,
  },
  fontSizes: {
    xs: 12,
    sm: 14,
    md: 16,
    lg: 18,
    xl: 22,
    xxl: 28,
  },
} as const;

export type Theme = typeof theme;
