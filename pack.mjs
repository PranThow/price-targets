import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { id, version } = JSON.parse(readFileSync("manifest.json", "utf8"));
const zip = `${id}-${version}.zip`;
// bsdtar (Windows and macOS) writes a zip when the name ends in .zip; Git Bash's GNU tar does not.
const tar = process.platform === "win32" ? `${process.env.SystemRoot}\\System32\\tar.exe` : "tar";
execFileSync(tar, ["-a", "-cf", zip, "manifest.json", "README.md", "dist/addon.js", "dist/addon.css"], { stdio: "inherit" });
console.log(zip);
