#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const command = args[0];

if (command !== 'init') {
  console.log('Usage: npx vibe-message init');
  process.exit(1);
}

console.log('🚀 Initializing Vibe Message Service Worker...');

const { swContent } = require('./sw-template');

// Common public directories in modern web frameworks
const possibleDirs = ['public', 'out', 'dist', 'static', '.'];
let targetDir = '.';

for (const dir of possibleDirs) {
  const fullPath = path.join(process.cwd(), dir);
  if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
    // We prefer 'public' if it exists, otherwise fallback
    if (dir === 'public') {
      targetDir = dir;
      break;
    }
    // If we haven't found public, just keep the first valid one
    if (targetDir === '.') {
      targetDir = dir;
    }
  }
}

const targetPath = path.join(process.cwd(), targetDir, 'push-sw.js');

try {
  fs.writeFileSync(targetPath, swContent);
  console.log(`✅ Successfully created Service Worker at: ${targetPath}`);
  console.log('You are all set to receive push notifications!');
} catch (error) {
  console.error('❌ Failed to create Service Worker:', error.message);
  process.exit(1);
}
