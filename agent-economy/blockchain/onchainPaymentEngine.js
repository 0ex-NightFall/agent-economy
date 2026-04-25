'use strict';

const { log } = require('../logger/logger');

/**
 * OnchainPaymentEngine
 *
 * Replaces the simulated PaymentEngine with real Circle USDC transfers on Arc testnet.
 * Falls back to simulation if DEMO_MODE=true or Circle is unavailable.
 */
class OnchainPaymentEngine {
  constructor({ circleClient, walletManager, initialBalance, maxCostPerRun, demoMode = false }) {
    this.circle         = circleClient;
    this.walletManager  = walletManager;
    this.balance        = initialBalance;
    this.initialBalance = initialBalance;
    this.maxCostPerRun  = maxCostPerRun;
    this.totalSpent     = 0;
    this.transactions   = [];
    this.demoMode       = demoMode;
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

    // ── Real onchain transfer ─────────────────────────────────────────────
    let txHash = null;
    let transferId = null;
    let onchain = false;

    if (!this.demoMode && this.circle && this.walletManager) {
      try {
        const orchestratorWallet = this.walletManager.get('ORCHESTRATOR');
        const apiProviderAddress = this._getProviderAddress(apiId);

        if (orchestratorWallet && apiProviderAddress) {
          log('payment', agentName,
            `Sending $${costUSDC.toFixed(6)} USDC onchain → ${apiProviderAddress.slice(0, 10)}...`,
            { reasoning: `Circle transfer: wallet ${orchestratorWallet.walletId}` }
          );

          const transfer = await this.circle.transfer({
            sourceWalletId:      orchestratorWallet.walletId,
            destinationAddress:  apiProviderAddress,
            amountUSDC:          costUSDC,
            memo:                `agent-economy:${agentName}:${apiId}`,
          });

          transferId = transfer.id;
          txHash     = transfer.transactionHash;
          onchain    = true;

          log('payment', agentName,
            `Transfer submitted: ${transferId}`,
            { reasoning: `txHash: ${txHash || 'pending'}` }
          );
        }
      } catch (err) {
        log('error', agentName,
          `Onchain transfer failed, falling back to simulation: ${err.message}`
        );
      }
    }

    // ── Deduct balance ────────────────────────────────────────────────────
    this.balance    -= costUSDC;
    this.totalSpent += costUSDC;

    const tx = {
      id:          transferId || `sim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      agent:       agentName,
      apiId,
      apiName,
      amount:      costUSDC,
      currency:    'USDC',
      timestamp:   new Date().toISOString(),
      balanceAfter: this.balance,
      onchain,
      txHash,
      network:     onchain ? 'arc-testnet' : 'simulation',
    };

    this.transactions.push(tx);

    const onchainTag = onchain ? `🔗 ONCHAIN` : `💭 SIM`;
    log('payment', agentName,
      `[${onchainTag}] Paid $${costUSDC.toFixed(6)} USDC for "${apiName}"`,
      { cost: costUSDC, balance: this.balance, reasoning: txHash ? `txHash: ${txHash}` : tx.id }
    );

    return { success: true, tx };
  }

  // Map API ids to demo provider wallet addresses on Arc testnet
  _getProviderAddress(apiId) {
    const PROVIDER_ADDRESSES = {
      'sentiment-premium': '0x1111111111111111111111111111111111111111',
      'sentiment-mid':     '0x2222222222222222222222222222222222222222',
      'sentiment-budget':  '0x3333333333333333333333333333333333333333',
      'market-premium':    '0x4444444444444444444444444444444444444444',
      'market-mid':        '0x5555555555555555555555555555555555555555',
      'market-budget':     '0x6666666666666666666666666666666666666666',
      'onchain-premium':   '0x7777777777777777777777777777777777777777',
      'onchain-mid':       '0x8888888888888888888888888888888888888888',
      'onchain-budget':    '0x9999999999999999999999999999999999999999',
      'report-premium':    '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      'report-budget':     '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    };
    return PROVIDER_ADDRESSES[apiId] || null;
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

module.exports = OnchainPaymentEngine;
