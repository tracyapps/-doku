const path = require("node:path");
const { createRequire } = require("node:module");

const proofRoot = __dirname;
const gameRoot = path.resolve(proofRoot, "../../app/src/game");
const artRoot = path.resolve(proofRoot, "../../app/public/assets/brand");
const sharedRoots = [proofRoot, gameRoot, artRoot];

function resolveProofRequest(context, moduleName, platform, hostIndex) {
  const sourceDir = path.dirname(context.originModulePath);
  const relative = moduleName.startsWith("./") || moduleName.startsWith("../");
  if (sourceDir === gameRoot && relative && moduleName.endsWith(".js")) {
    // The existing game uses NodeNext's .js specifiers for TypeScript source.
    moduleName = moduleName.slice(0, -3);
  }
  if (platform === "macos" && (moduleName === "react-native" || moduleName.startsWith("react-native/"))) {
    moduleName = "react-native-macos" + moduleName.slice("react-native".length);
  }
  if (sharedRoots.includes(sourceDir) && !relative && !path.isAbsolute(moduleName)) {
    // Shared source and Metro's asset imports use the native host's dependencies.
    context = { ...context, originModulePath: hostIndex };
  }
  return context.resolveRequest(context, moduleName, platform);
}

module.exports = function createNativeMetroConfig(hostRoot) {
  const requireFromHost = createRequire(path.join(hostRoot, "package.json"));
  const { getDefaultConfig, mergeConfig } = requireFromHost("@react-native/metro-config");
  const defaults = getDefaultConfig(hostRoot);
  const hostIndex = path.join(hostRoot, "index.js");
  return mergeConfig(defaults, {
    watchFolders: sharedRoots,
    resolver: {
      platforms: [...new Set([...defaults.resolver.platforms, "macos"])],
      resolveRequest(context, name, platform) {
        return resolveProofRequest(context, name, platform, hostIndex);
      },
    },
  });
};
