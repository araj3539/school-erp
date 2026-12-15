/** @type {import("tailwindcss").Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        primary: {
          50: "#ecfeff",
          100: "#cffafe",
          200: "#99f6e4",
          300: "#5eead4",
          400: "#2dd4bf",
          500: "#14b8a6",
          600: "#0d9488",
          700: "#0f766e",
          800: "#115e59",
          900: "#134e4a",
          950: "#06151e",
        },
        cyber: {
          cyan: "#22d3ee",
          violet: "#818cf8",
          emerald: "#34d399",
          obsidian: "#050b14",
        },
        gray: {
          50: "#f8fafc",
          100: "#f1f5f9",
          200: "#e2e8f0",
          300: "#cbd5e1",
          400: "#94a3b8",
          500: "#64748b",
          600: "#475569",
          700: "#334155",
          800: "#1e293b",
          900: "#0f172a",
          950: "#020617",
        },
      },
      borderRadius: {
        md: "12px",
        lg: "16px",
        xl: "18px",
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 28px -12px rgba(13, 148, 136, 0.08)",
        lift: "0 18px 42px -12px rgba(6, 21, 30, 0.14), 0 0 0 1px rgba(20, 184, 166, 0.16)",
        glow: "0 0 0 1px rgba(45, 212, 191, 0.35), 0 10px 30px -6px rgba(13, 148, 136, 0.35)",
        neon: "0 0 24px -4px rgba(34, 211, 238, 0.45), 0 0 0 1px rgba(34, 211, 238, 0.28)",
      },
      animation: {
        "pulse-slow": "pulse 3.5s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "aurora-drift": "aurora-drift 18s ease-in-out infinite alternate",
        "float-slow": "float-slow 7s ease-in-out infinite",
        "orbit-slow": "spin 34s linear infinite",
        "orbit-reverse": "spin 48s linear infinite reverse",
      },
      keyframes: {
        "aurora-drift": {
          "0%": { transform: "translate3d(-3%, -2%, 0) scale(1)" },
          "50%": { transform: "translate3d(4%, 3%, 0) scale(1.06)" },
          "100%": { transform: "translate3d(-2%, 4%, 0) scale(0.98)" },
        },
        "float-slow": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-8px)" },
        },
      },
    },
  },
  plugins: [],
};
