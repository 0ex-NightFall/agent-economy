'use strict';

const fs = require('fs');
const path = require('path');

const userConfigPath = path.join(__dirname, 'user-config.json');
const apisPath = require('./marketplace/apis.json');

let userConfig;
try {
  userConfig = JSON.parse(fs.readFileSync(userConfigPath, 'utf8'));
} catch (e) {
  console.error('[CONFIG] Failed to load user-config.json:', e.message);
  process.exit(1);
}

module.exports = {
  wallet: userConfig.wallet,
  limits: userConfig.limits,
  preferences: userConfig.preferences,
  apis: apisPath,
};
