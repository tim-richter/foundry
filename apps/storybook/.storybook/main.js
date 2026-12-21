import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

export default {
  framework: "@storybook/html-vite",
  stories: ["../stories/*.stories.js"],
  // templates/styles/scripts live in modules/jukebox, outside this package
  viteFinal: cfg => ({ ...cfg, server: { ...cfg.server, fs: { allow: [root] } } })
};
