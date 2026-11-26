const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// This app keeps its own npm lockfile; make the shared, dependency-free tokens
// visible to Metro without pulling the Web app or its node_modules into scope.
config.watchFolders = [...new Set([...config.watchFolders, path.resolve(__dirname, '../../shared')])];

module.exports = config;
