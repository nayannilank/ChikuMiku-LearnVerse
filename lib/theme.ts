/** Child-friendly, high-contrast palette and spacing used across screens. */
export const theme = {
  colors: {
    bg: "#fdf6ff",
    surface: "#ffffff",
    primary: "#7c3aed",
    primaryDark: "#5b21b6",
    accent: "#f59e0b",
    success: "#16a34a",
    danger: "#dc2626",
    text: "#1f2937",
    muted: "#6b7280",
    border: "#ede9fe",
  },
  radius: { sm: 10, md: 16, lg: 24 },
  spacing: (n: number) => n * 4,
  category: {
    language: "#7c3aed",
    math: "#2563eb",
    science: "#16a34a",
    computers: "#db2777",
    other: "#f59e0b",
  } as Record<string, string>,
};
