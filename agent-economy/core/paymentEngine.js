'use strict';

const { log } = require('../logger/logger');

class PaymentEngine {
  constructor(initialBalance, maxCostPerRun) {
    this.balance        = initialBalance;
    this.initialBalance = initialBalance;
    this.maxCostPerRun  = maxCostPerRun;
    this.totalSpent     = 0;
    this.transactions   = [];
  }

  // 🔥 TX GENERATOR (WEB3 FEEL)
  generateTxId() {
    return '0x' + Math.random().toString(16).substring(2, 10).toUpperCase();
  }

  canAfford(cost) {
    const wouldExceedMax = (this.totalSpent + cost) > this.maxCostPerRun;
    const insufficientBalance = cost > this.balance;
    return !wouldExceedMax && !insufficientBalance;
  }

  pay(agentName, apiId, apiName, cost) {
    if (!this.canAfford(cost)) {
      const reason = (this.totalSpent + cost) > this.maxCostPerRun
        ? `would exceed maxCostPerRun ($${this.maxCostPerRun.toFixed(4)})`
        : `insufficient balance ($${this.balance.toFixed(4)} < $${cost.toFixed(4)})`;

      log('rejection', agentName,
        `Payment DENIED for "${apiName}" — ${reason}`,
        { cost, balance: this.balance, reasoning: reason }
      );

      if (global.sendLog) {
        global.sendLog(`🚫 Payment denied for ${apiName}`);
      }

      return { success: false, reason };
    }

    // 💸 Deduct
    this.balance    -= cost;
    this.totalSpent += cost;

    const txId = this.generateTxId();

    const tx = {
      id: txId,
      agent: agentName,
      apiId,
      apiName,
      amount: cost,
      currency: 'USDC',
      timestamp: new Date().toISOString(),
      balanceAfter: this.balance,
    };

    this.transactions.push(tx);

    // 🖥️ CLI LOG
    log('payment', agentName,
      `Paid $${cost.toFixed(4)} USDC for "${apiName}"`,
      { cost, balance: this.balance, reasoning: `TX: ${txId}` }
    );

    // 🌐 REAL-TIME WEB LOG
    if (global.sendLog) {
      global.sendLog(`💸 ${apiName} → $${cost.toFixed(4)} | TX: ${txId}`);
    }

    return { success: true, tx };
  }

  remainingBudget() {
    return Math.min(this.balance, this.maxCostPerRun - this.totalSpent);
  }

  getSummary() {
    return {
      initialBalance: this.initialBalance,
      totalSpent:     this.totalSpent,
      finalBalance:   this.balance,
      maxCostPerRun:  this.maxCostPerRun,
      transactions:   this.transactions,
      underBudget:    this.totalSpent <= this.maxCostPerRun,
    };
  }
}

module.exports = PaymentEngine;