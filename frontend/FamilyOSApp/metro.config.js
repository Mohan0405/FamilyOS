// https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Ensure Metro resolves .web.ts / .web.tsx stubs before their native counterparts.
// The default sourceExts already includes 'web' platform resolution, but this
// makes the order explicit and adds .web.js for third-party packages.
const { sourceExts } = config.resolver;
config.resolver.sourceExts = [
  // Platform-specific web first
  'web.tsx', 'web.ts', 'web.jsx', 'web.js',
  // Then the rest
  ...sourceExts.filter(e => !e.startsWith('web.')),
];

module.exports = config;
