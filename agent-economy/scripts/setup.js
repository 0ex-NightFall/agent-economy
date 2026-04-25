#!/usr/bin/env node
'use strict';

require('dotenv').config();

const CircleClient  = require('../blockchain/circleClient');
const WalletManager = require('../blockchain/walletManager');
const { C }         = require('../logger/logger');

async function setup() {
  console.log(`\n${C.cyan}${C.bold}🔧 Agent Economy — Setup${C.reset}\n`);

  // 1. Check API key
  if (!process.env.CIRCLE_API_KEY || process.env.CIRCLE_API_KEY === 'your_circle_api_key_here') {
    console.log(`${C.red}❌ CIRCLE_API_KEY not set!${C.reset}`);
    process.exit(1);
  }

  // 2. Init Circle client
  let circle;
  try {
    circle = new CircleClient(process.env.CIRCLE_API_KEY);
    console.log(`${C.green}✓ Circle API key valid${C.reset}`);
  } catch (e) {
    console.log(`${C.red}❌ Circle client error: ${e.message}${C.reset}`);
    process.exit(1);
  }

  // 3. Create wallets
  console.log(`\n${C.bold}Creating agent wallets on Arc testnet...${C.reset}`);
  const wm = new WalletManager(circle);

  let wallets;
  try {
    wallets = await wm.init();
  } catch (e) {
    console.log(`${C.red}❌ Wallet creation failed: ${e.message}${C.reset}`);
    console.log(`${C.gray}Full error: ${e.stack}${C.reset}`);
    process.exit(1);
  }

  console.log(`\n${C.green}✓ Wallets ready:${C.reset}`);
  for (const [agent, info] of Object.entries(wallets)) {
    console.log(`  ${C.white}${agent.padEnd(20)}${C.reset} ${C.gray}${info.address}${C.reset}`);
  }

  // 4. Fund instruction
  const orchAddress = wallets.ORCHESTRATOR?.address;

  console.log(`\n${C.yellow}${C.bold}⚠ Fund wallet:${C.reset}`);
  console.log(`  Address: ${C.cyan}${orchAddress}${C.reset}`);
  console.log(`  Faucet:  https://faucet.circle.com`);
  console.log(`  Network: Arc Testnet`);
  console.log(`  Amount:  1 USDC\n`);

  console.log(`${C.green}${C.bold}✅ Setup complete!${C.reset}`);
  console.log(`Next: node index.js\n`);
}

setup().catch(err => {
  console.error(`${C.red}Setup failed:${C.reset}`, err.message);
  process.exit(1);
});