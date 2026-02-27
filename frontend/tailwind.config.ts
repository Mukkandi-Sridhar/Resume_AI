import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./stores/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        ink: "#0F172A",
        paper: "#FFFFFF",
        brand: {
          DEFAULT: "#4F46E5",
          soft: "#EEF2FF"
        },
        accent: "#14B8A6",
        background: "#F8FAFC"
      },
      fontFamily: {
        sans: [
          "Inter",
          "Segoe UI",
          "Helvetica Neue",
          "sans-serif"
        ],
        display: [
          "Inter",
          "Geist",
          "sans-serif"
        ]
      },
      boxShadow: {
        panel: "0 8px 24px rgba(15, 23, 42, 0.10)",
        paper: "0 10px 28px rgba(15, 23, 42, 0.12)"
      },
      keyframes: {
        pulseLine: {
          "0%, 100%": { opacity: "0.35" },
          "50%": { opacity: "1" }
        },
        sectionFlash: {
          "0%": { backgroundColor: "rgba(79, 70, 229, 0.16)" },
          "100%": { backgroundColor: "transparent" }
        }
      },
      animation: {
        pulseLine: "pulseLine 1.1s ease-in-out infinite",
        sectionFlash: "sectionFlash 1.4s ease-out forwards"
      }
    }
  },
  plugins: []
};

export default config;
