import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        cream: "#FAF6EE",
        ivory: "#FFFDF8",
        warmborder: "#E8E0D2",
        navy: "#0F172A",
        royal: "#2563EB"
      }
    }
  },
  plugins: []
};
export default config;
