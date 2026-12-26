/** For bundle.mjs: the app's own settings, with this folder let in, and expo-router left out (router.js). */
const path = require("node:path");
const app = path.resolve(__dirname, "../../../mobile");
const { getDefaultConfig } = require(require.resolve("expo/metro-config", { paths: [app] }));

const config = getDefaultConfig(app);
const was = config.resolver.resolveRequest;
config.watchFolders = [...(config.watchFolders ?? []), __dirname];
config.resolver.nodeModulesPaths = [...(config.resolver.nodeModulesPaths ?? []), path.join(app, "node_modules")];
config.resolver.resolveRequest = (ctx, name, platform) => (name === "expo-router" ? { type: "sourceFile", filePath: path.join(__dirname, "router.js") } : (was ?? ctx.resolveRequest)(ctx, name, platform));
module.exports = config;
