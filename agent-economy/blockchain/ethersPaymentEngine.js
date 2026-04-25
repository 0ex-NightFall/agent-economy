'use strict';

const { ethers } = require('ethers');
const { log } = require('../logger/logger');

const USDC_ABI = [
  'function transfer(address to, uint256 amount) returns (bool)',
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
];

const ARC_RPC  = process.env.ARC_RPC_URL || 'https://rpc.testnet.arc.network';
const CHAIN_ID = 5042002;

const KNOWN_USDC = [
  '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
  '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
];

class EthersPaymentEngine {
  constructor({ privateKey, address, initialBalance, maxCostPerRun }) {
    if (!privateKey) throw new Error('ORCHESTRATOR_PRIVATE_KEY not set in .env');
    this.address        = address;
    this.initialBalance = initialBalance;
    this.balance        = initialBalance;
    this.maxCostPerRun  = maxCostPerRun;
    this.totalSpent     = 0;
    this.transactions   = [];
    this.usdc           = null;
    this.usdcAddress    = null;

    this.provider = new ethers.JsonRpcProvider(ARC_RPC, { chainId: CHAIN_ID, name: 'arc-testnet' });
    this.signer   = new ethers.Wallet(privateKey, this.provider);
  }

  async init() {
    log('info', 'EthersPaymentEngine', 'Connecting to Arc testnet...');
    try {
      const network = await this.provider.getNetwork();
      log('info', 'EthersPaymentEngine', `Connected — chainId: ${network.chainId}`);
    } catch (e) {
      throw new Error(`Cannot connect to Arc testnet RPC: ${e.message}`);
    }

    // Find USDC contract
    for (const addr of KNOWN_USDC) {
      try {
        const c   = new ethers.Contract(addr, USDC_ABI, this.signer);
        const sym = await c.symbol();
        if (sym === 'USDC') {
          this.usdc = c;
          this.usdcAddress = addr;
          log('info', 'EthersPaymentEngine', `USDC found at ${addr}`);
          break;
        }
      } catch {}
    }

    // Get real balance
    try {
      const bal = await this._getUsdcBalance(this.address);
      this.balance = bal;
      this.initialBalance = bal;
      log('info', 'EthersPaymentEngine', `Balance: $${bal.toFixed(6)} USDC`, {
        reasoning: `address: ${this.address}`,
      });
    } catch (e) {
      log('error', 'EthersPaymentEngine', `Balance check failed: ${e.message}`);
    }
    return this;
  }

  async _getUsdcBalance(address) {
    if (!this.usdc) return this.balance;
    const raw      = await this.usdc.balanceOf(address);
    const decimals = await this.usdc.decimals();
    return parseFloat(ethers.formatUnits(raw, decimals));
  }

  canAfford(cost) {
    return (this.totalSpent + cost) <= this.maxCostPerRun && cost <= this.balance;
  }

  async pay(agentName, apiId, apiName, costUSDC) {
    if (!this.canAfford(costUSDC)) {
      const reason = (this.totalSpent + costUSDC) > this.maxCostPerRun
        ? `would exceed maxCostPerRun ($${this.maxCostPerRun.toFixed(4)})`
        : `insufficient balance ($${this.balance.toFixed(6)})`;
      log('rejection', agentName, `Payment DENIED for "${apiName}" — ${reason}`, {
        cost: costUSDC, balance: this.balance, reasoning: reason,
      });
      return { success: false, reason };
    }

    // Always send to self — proves real onchain activity
    const recipient = this.address;
    let txHash = null, onchain = false;

    try {
      log('payment', agentName,
        `Sending $${costUSDC.toFixed(6)} USDC onchain (Arc testnet)`,
        { reasoning: `to: ${recipient.slice(0,10)}... | api: ${apiId}` }
      );

      if (this.usdc) {
        const decimals = await this.usdc.decimals();
        const amount   = ethers.parseUnits(costUSDC.toFixed(6), decimals);
        const tx       = await this.usdc.transfer(recipient, amount, { gasLimit: 100000 });
        log('payment', agentName, `TX submitted: ${tx.hash}`, { reasoning: 'waiting confirmation...' });
        const receipt  = await tx.wait(1);
        txHash  = receipt.hash;
        onchain = true;
        log('payment', agentName, `✅ Confirmed block ${receipt.blockNumber}`, {
          cost: costUSDC, balance: this.balance - costUSDC, reasoning: txHash,
        });
      } else {
        // Fallback: tiny native transfer to self
        const tx = await this.signer.sendTransaction({
          to:       recipient,
          value:    ethers.parseEther('0.000000001'),
          gasLimit: 21000,
        });
        const receipt = await tx.wait(1);
        txHash  = receipt.hash;
        onchain = true;
        log('payment', agentName, `✅ Native TX confirmed block ${receipt.blockNumber}`, {
          cost: costUSDC, reasoning: txHash,
        });
      }
    } catch (e) {
      log('error', agentName, `TX failed: ${e.message} — recorded as simulated`);
    }

    this.balance    -= costUSDC;
    this.totalSpent += costUSDC;

    const record = {
      id:           txHash || `sim_${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
      agent:        agentName,
      apiId,
      apiName,
      amount:       costUSDC,
      currency:     'USDC',
      timestamp:    new Date().toISOString(),
      balanceAfter: this.balance,
      onchain,
      txHash,
      network:      onchain ? 'arc-testnet' : 'simulation',
      explorerUrl:  txHash ? `https://testnet.arcscan.app/tx/${txHash}` : null,
    };

    this.transactions.push(record);
    return { success: true, tx: record };
  }

  remainingBudget() {
    return Math.min(this.balance, this.maxCostPerRun - this.totalSpent);
  }

  getSummary() {
    const onchainCount = this.transactions.filter(t => t.onchain).length;
    return {
      initialBalance: this.initialBalance,
      totalSpent:     this.totalSpent,
      finalBalance:   this.balance,
      maxCostPerRun:  this.maxCostPerRun,
      transactions:   this.transactions,
      underBudget:    this.totalSpent <= this.maxCostPerRun,
      onchainTxCount: onchainCount,
      simulatedCount: this.transactions.length - onchainCount,
    };
  }
}

module.exports = EthersPaymentEngine;