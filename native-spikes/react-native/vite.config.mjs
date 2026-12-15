import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  base: "./",
  server: {
    fs: {
      allow: [".", "../../app/src/game", "../../app/public/assets/brand"]
        .map((path) => fileURLToPath(new URL(path, import.meta.url))),
    },
  },
  resolve: { alias: [{ find: /^react-native$/, replacement: "react-native-web" }] },
  oxc: { jsx: { runtime: "automatic" } },
});
