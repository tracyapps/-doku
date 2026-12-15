import { readFile, writeFile } from "node:fs/promises";

const host = new URL("./DokuRendererProof/", import.meta.url);
const app = JSON.parse(await readFile(new URL("app.json", host), "utf8"));
const manifest = JSON.parse(await readFile(new URL("package.json", host), "utf8"));

if (app.name !== "DokuRendererProof" ||
    manifest.dependencies?.["react-native"] !== "0.83.10" ||
    manifest.devDependencies?.["@react-native/metro-config"] !== "0.83.10") {
  throw new Error("Generate the DokuRendererProof host with React Native 0.83.10 first.");
}

const indexFile = new URL("index.js", host);
const metroFile = new URL("metro.config.js", host);
const index = "import '../native-entry';\n";
const metro = "module.exports = require('../metro.native.cjs')(__dirname);\n";
const [oldIndex, oldMetro] = await Promise.all([
  readFile(indexFile, "utf8"),
  readFile(metroFile, "utf8"),
]);

const stockIndex = [
  "import { AppRegistry } from 'react-native';",
  "import App from './App';",
  "import { name as appName } from './app.json';",
  "AppRegistry.registerComponent(appName, () => App);",
].join("\n");
const stockMetro = [
  "const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');",
  "const config = {};",
  "module.exports = mergeConfig(getDefaultConfig(__dirname), config);",
].join("\n");

function templateCode(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .join("\n");
}

if ((oldIndex !== index && templateCode(oldIndex) !== stockIndex) ||
    (oldMetro !== metro && templateCode(oldMetro) !== stockMetro)) {
  throw new Error("The generated host entry or Metro config has been customized. Review it before wiring the proof.");
}

await writeFile(indexFile, index);
await writeFile(metroFile, metro);
console.log("Wired the shared player into the generated DokuRendererProof host.");
