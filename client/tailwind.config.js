/** @type {import("tailwindcss").Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          50: "#f0f6f2",
          100: "#dfede4",
          200: "#bfd9c9",
          300: "#99c2a8",
          400: "#6aa283",
          500: "#478363",
          600: "#2d674b",
          700: "#205239",
          800: "#1b422f",
          900: "#183829"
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
          950: "#020617"
        }
      },
      borderRadius: {
        md: "6px",
        lg: "8px",
        xl: "10px",
        "2xl": "12px"
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.04)",
        lift: "0 10px 30px rgba(15, 23, 42, 0.06)"
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
    }
  },
  plugins: []
};
