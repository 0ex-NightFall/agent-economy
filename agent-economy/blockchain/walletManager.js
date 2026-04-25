'use strict';

const fs   = require('fs');
const path = require('path');
const { log } = require('../logger/logger');

const ENV_PATH = path.join(__dirname, '..', '.env');

const AGENTS = ['ORCHESTRATOR', 'DATA_AGENT', 'ANALYSIS_AGENT', 'REPORT_AGENT'];

class WalletManager {
  constructor(circleClient) {
    this.circle  = circleClient;
    this.wallets = {};
  }

  /**
   * Load wallets from env. Create missing ones via Circle API.
   */
  async init() {
    log('info', 'WalletManager', 'Initializing agent wallets...');

    for (const agent of AGENTS) {
      const walletId = process.env[`${agent}_WALLET_ID`];
      const address  = process.env[`${agent}_ADDRESS`];

      if (walletId && address) {
        this.wallets[agent] = { walletId, address };
        log('info', 'WalletManager', `${agent} wallet loaded`, {
          reasoning: `address: ${address}`,
        });
      } else {
        log('info', 'WalletManager', `Creating new wallet for ${agent}...`);
        const wallet = await this.circle.createWallet(`agent-economy-${agent.toLowerCase()}`);
        this.wallets[agent] = {
          walletId: wallet.id,
          address:  wallet.address,
        };
        this._persistToEnv(agent, wallet.id, wallet.address);
        log('info', 'WalletManager', `${agent} wallet created`, {
          reasoning: `id: ${wallet.id} | address: ${wallet.address}`,
        });
      }
    }

    return this.wallets;
  }

  get(agentName) {
    // Normalize: DataAgent → DATA_AGENT
    const key = agentName.replace(/([A-Z])/g, '_$1').toUpperCase().replace(/^_/, '');
    return this.wallets[key] || this.wallets[agentName] || null;
  }

  async getBalances() {
    const balances = {};
    for (const [agent, info] of Object.entries(this.wallets)) {
      try {
        balances[agent] = await this.circle.getWalletBalance(info.walletId);
      } catch {
        balances[agent] = 0;
      }
    }
    return balances;
  }

  _persistToEnv(agent, walletId, address) {
    try {
      let content = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';

      const setLine = (key, val) => {
        const re = new RegExp(`^${key}=.*$`, 'm');
        if (re.test(content)) {
          content = content.replace(re, `${key}=${val}`);
        } else {
          content += `\n${key}=${val}`;
        }
      };

      setLine(`${agent}_WALLET_ID`, walletId);
      setLine(`${agent}_ADDRESS`,   address);
      fs.writeFileSync(ENV_PATH, content);
    } catch (e) {
      log('error', 'WalletManager', `Could not persist wallet to .env: ${e.message}`);
    }
  }
}

module.exports = WalletManager;
