/** @type {import("tailwindcss").Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          50: "#eff8f6",
          100: "#d9eee8",
          200: "#b6dfd4",
          300: "#8ac9ba",
          400: "#58ad9c",
          500: "#338f80",
          600: "#206e63",
          700: "#195b54",
          800: "#184b47",
          900: "#183e3c",
          950: "#142f34"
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
        md: "12px",
        lg: "16px",
        xl: "18px"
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
