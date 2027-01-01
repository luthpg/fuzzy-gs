import { defineConfig } from "rolldown";
import { removeExportPlugin } from "rolldown-plugin-remove-export";

const outputFile = "app.js";

export default defineConfig({
  input: "src/app.ts",
  output: {
    format: "esm",
    file: `dist/gas/${outputFile}`,
  },
  plugins: [removeExportPlugin()],
});
