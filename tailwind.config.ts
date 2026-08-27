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
          "border-subtle": "var(--dp-border-subtle)",
          text: "var(--dp-text)",
          "text-2": "var(--dp-text-2)",
          "text-3": "var(--dp-text-3)",
          accent: "var(--dp-accent)",
          "accent-hover": "var(--dp-accent-hover)",
          "accent-light": "var(--dp-accent-light)",
          ochre: "var(--dp-ochre)",
          emerald: "var(--dp-emerald)",
          amber: "var(--dp-amber)",
          rose: "var(--dp-rose)",
          canvas: "var(--dp-canvas-dot)"
        }
      },
      borderRadius: {
        dp: "var(--dp-radius)",
        "dp-sm": "var(--dp-radius-sm)",
        "dp-lg": "var(--dp-radius-lg)"
      },
      boxShadow: {
        sm: "var(--dp-shadow-sm)",
        DEFAULT: "var(--dp-shadow)",
        lg: "var(--dp-shadow-lg)",
        card: "var(--dp-card-shadow)"
      },
      animation: {
        "fade-in": "fadeIn 0.4s ease-out both",
        "slide-up": "slideUp 0.45s cubic-bezier(0.16, 1, 0.3, 1) both",
        "scale-in": "scaleIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) both"
      }
    }
  },
  plugins: []
};

export default config;
