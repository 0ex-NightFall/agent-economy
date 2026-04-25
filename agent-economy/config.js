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

const PROVIDERS = {
  market_data: "0x1111111111111111111111111111111111111111",
  sentiment: "0x2222222222222222222222222222222222222222",
  report: "0x3333333333333333333333333333333333333333"
};

module.exports = {
  wallet: userConfig.wallet,
  limits: userConfig.limits,
  preferences: userConfig.preferences,
  apis: apisPath,
  providers: PROVIDERS
};