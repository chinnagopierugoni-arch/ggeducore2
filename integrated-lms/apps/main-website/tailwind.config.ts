import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        espresso: "#160F0C",
        espresso2: "#24150F",
        mahogany: "#321B12",
        coral: "#FF553B",
        coral2: "#F46A4B",
        cream: "#F5F0E6",
        mutedcream: "#B8AAA0"
      }
    }
  },
  plugins: []
};
export default config;
