import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        dp: {
          bg: "var(--dp-bg)",
          surface: "var(--dp-surface)",
          "surface-2": "var(--dp-surface-2)",
          "surface-3": "var(--dp-surface-3)",
          border: "var(--dp-border)",
          text: "var(--dp-text)",
          "text-2": "var(--dp-text-2)",
          "text-3": "var(--dp-text-3)",
          indigo: "var(--dp-indigo)",
          violet: "var(--dp-violet)",
          cyan: "var(--dp-cyan)",
          emerald: "var(--dp-emerald)",
          amber: "var(--dp-amber)",
          rose: "var(--dp-rose)"
        }
      },
      borderRadius: {
        dp: "var(--dp-radius)",
        "dp-sm": "var(--dp-radius-sm)"
      },
      animation: {
        "fade-in": "fadeIn 0.5s ease-out both",
        "slide-up": "slideUp 0.55s ease-out both",
        "scale-in": "scaleIn 0.4s ease-out both"
      }
    }
  },
  plugins: []
};

export default config;
