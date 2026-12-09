// Runs before dev/build/start. If required packages are missing from node_modules
// (this folder has had packages removed by something outside npm), reinstall them
// instead of failing with "Cannot find module ... next".
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";

const required = ["next/dist/bin/next", "react/package.json", "react-dom/package.json", "lucide-react/package.json"];
const missing = required.filter((p) => !existsSync(new URL(`../node_modules/${p}`, import.meta.url)));

if (missing.length) {
  console.log(`Missing packages (${missing.map((p) => p.split("/")[0]).join(", ")}). Running npm install...`);
  execSync("npm install --no-audit --no-fund", { stdio: "inherit", cwd: new URL("..", import.meta.url) });
}
