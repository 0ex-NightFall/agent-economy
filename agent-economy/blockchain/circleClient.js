'use strict';

const axios = require('axios');

class CircleClient {
  constructor(apiKey) {
    if (!apiKey) {
      throw new Error('CIRCLE_API_KEY not set');
    }

    this.http = axios.create({
      baseURL: 'https://api-sandbox.circle.com/v1',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      timeout: 20000
    });
  }

  // =========================
  // CREATE WALLET (ARC TESTNET)
  // =========================
  async createWallet(name) {
  try {
    const res = await this.http.post('/w3s/wallets', {
      idempotencyKey: `wallet-${name}-${Date.now()}`,
      name,
      blockchains: ['arc-testnet'] // 🔥 FIX
    });

    return res.data.data;
  } catch (err) {
    console.error('❌ Circle createWallet error:');
    console.error(JSON.stringify(err.response?.data, null, 2));
    throw err;
  }
}

  // =========================
  // LIST WALLETS
  // =========================
  async listWallets() {
    try {
      const res = await this.http.get('/w3s/wallets');
      return res.data.data.wallets || [];
    } catch (err) {
      console.error('❌ Circle listWallets error:');
      console.error(err.response?.data || err.message);
      throw err;
    }
  }

  // =========================
  // GET BALANCE
  // =========================
  async getWalletBalance(walletId) {
    try {
      const res = await this.http.get(`/w3s/wallets/${walletId}/balances`);
      const balances = res.data.data.tokenBalances || [];

      const usdc = balances.find(b => b.token.symbol === 'USDC');
      return usdc ? parseFloat(usdc.amount) : 0;
    } catch (err) {
      console.error('❌ Circle balance error:');
      console.error(err.response?.data || err.message);
      throw err;
    }
  }

  // =========================
  // TRANSFER USDC
  // =========================
  async transfer({ sourceWalletId, destinationAddress, amountUSDC }) {
    try {
      const res = await this.http.post('/w3s/transfers', {
        idempotencyKey: `tx-${Date.now()}`,
        source: {
          type: 'wallet',
          id: sourceWalletId
        },
        destination: {
          type: 'blockchain',
          address: destinationAddress,
          chain: 'ARC_TESTNET'
        },
        amount: {
          amount: amountUSDC.toFixed(6),
          currency: 'USDC'
        }
      });

      return res.data.data;
    } catch (err) {
      console.error('❌ Circle transfer error:');
      console.error(err.response?.data || err.message);
      throw err;
    }
  }
}

module.exports = CircleClient;