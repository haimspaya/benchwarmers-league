import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        pitch: { 50: "#f0fdf4", 400: "#4ade80", 500: "#22c55e", 600: "#16a34a", 700: "#15803d" },
        ink: { 800: "#161a20", 900: "#0f1216", 950: "#0a0c0f" },
      },
      fontFamily: { sans: ["var(--font-heb)", "system-ui", "sans-serif"] },
      keyframes: {
        pop: { "0%": { transform: "scale(.8)", opacity: "0" }, "100%": { transform: "scale(1)", opacity: "1" } },
        flash: {
          "0%, 100%": { opacity: "0", transform: "scale(.94)" },
          "50%": { opacity: "1", transform: "scale(1.04)" },
        },
      },
      animation: { pop: "pop .18s ease-out", flash: "flash 1.4s ease-in-out infinite" },
    },
  },
  plugins: [],
};
export default config;
