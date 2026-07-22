import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eaf3ff",
          100: "#d3e7ff",
          200: "#a6cfff",
          300: "#70b0ff",
          400: "#3d8bff",
          500: "#0070f2",
          600: "#0058c9",
          700: "#0044a0",
          800: "#003377",
          900: "#00224f",
        },
        surface: {
          DEFAULT: "#f5f7fa",
          muted: "#eef1f6",
        },
        ink: {
          DEFAULT: "#1d2433",
          muted: "#5b6477",
          subtle: "#8992a3",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(16, 24, 40, 0.04), 0 1px 3px rgba(16, 24, 40, 0.06)",
        card: "0 2px 8px rgba(16, 24, 40, 0.06), 0 1px 2px rgba(16, 24, 40, 0.04)",
        elevated: "0 8px 24px rgba(16, 24, 40, 0.10)",
      },
      borderRadius: {
        xl2: "1.25rem",
      },
      backgroundImage: {
        "copilot-gradient": "linear-gradient(135deg, #0070f2 0%, #6b4eff 100%)",
      },
      keyframes: {
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        bounce_dot: {
          "0%, 80%, 100%": { transform: "scale(0.6)", opacity: "0.5" },
          "40%": { transform: "scale(1)", opacity: "1" },
        },
      },
      animation: {
        "fade-in-up": "fade-in-up 0.35s ease-out",
        "bounce-dot": "bounce_dot 1.2s infinite ease-in-out",
      },
    },
  },
  plugins: [],
} satisfies Config;
