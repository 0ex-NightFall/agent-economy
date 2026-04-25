'use strict';

const axios = require('axios');
const { ethers } = require('ethers');

/**
 * x402 Payment Protocol Client
 *
 * Flow:
 * 1. Client hits API → gets 402 Payment Required + payment details
 * 2. Client signs EIP-712 payment authorization
 * 3. Client retries with X-Payment header
 * 4. Facilitator verifies + settles on Arc
 * 5. API returns 200 with data
 */
class X402Client {
  constructor({ facilitatorUrl, privateKey, address, arcRpcUrl }) {
    this.facilitatorUrl = facilitatorUrl || 'https://facilitator.x402.org';
    this.address = address;

    if (privateKey) {
      const provider = new ethers.JsonRpcProvider(arcRpcUrl);
      this.wallet = new ethers.Wallet(privateKey, provider);
    }

    this.http = axios.create({ timeout: 15000 });
  }

  /**
   * Make a paid HTTP request using x402 protocol
   */
  async fetch(url, options = {}) {
    // Step 1: Initial request — expect 402
    let response;
    try {
      response = await this.http.get(url, options);
      return response.data; // Free endpoint, no payment needed
    } catch (err) {
      if (!err.response || err.response.status !== 402) throw err;
      response = err.response;
    }

    // Step 2: Parse payment requirements from 402
    const paymentDetails = response.data;
    const { amount, currency, recipient, network, scheme } = this._parsePaymentDetails(paymentDetails);

    // Step 3: Create and sign payment
    const payment = await this._signPayment({ amount, currency, recipient, network, scheme });

    // Step 4: Retry with X-Payment header
    const paid = await this.http.get(url, {
      ...options,
      headers: {
        ...options.headers,
        'X-Payment': JSON.stringify(payment),
        'X-Payment-Scheme': scheme,
      },
    });

    return {
      data: paid.data,
      payment: {
        amount,
        currency,
        recipient,
        txHash: paid.headers['x-payment-receipt'],
      },
    };
  }

  _parsePaymentDetails(details) {
    // x402 standard payment details format
    return {
      amount:    details.amount || details.x402Version?.amount || '0.001',
      currency:  details.currency || 'USDC',
      recipient: details.recipient || details.payTo,
      network:   details.network || 'arc-testnet',
      scheme:    details.scheme || 'exact',
      nonce:     details.nonce || Date.now().toString(),
    };
  }

  async _signPayment({ amount, currency, recipient, network, scheme, nonce }) {
    if (!this.wallet) {
      // Simulation mode — return unsigned payment for demo
      return {
        scheme,
        network,
        payload: {
          from: this.address || '0xDEMO',
          to: recipient,
          amount,
          currency,
          nonce: nonce || Date.now().toString(),
          signature: '0xSIMULATED',
        },
      };
    }

    // EIP-712 signature for x402
    const domain = {
      name: 'x402Payment',
      version: '1',
      chainId: 2424, // Arc testnet chain ID
    };

    const types = {
      Payment: [
        { name: 'from',     type: 'address' },
        { name: 'to',       type: 'address' },
        { name: 'amount',   type: 'string'  },
        { name: 'currency', type: 'string'  },
        { name: 'nonce',    type: 'string'  },
      ],
    };

    const value = {
      from:     this.address,
      to:       recipient,
      amount:   amount.toString(),
      currency,
      nonce:    nonce || Date.now().toString(),
    };

    const signature = await this.wallet.signTypedData(domain, types, value);

    return {
      scheme,
      network,
      payload: { ...value, signature },
    };
  }

  /**
   * Verify a payment via the facilitator
   */
  async verify(payment, paymentDetails) {
    try {
      const res = await this.http.post(`${this.facilitatorUrl}/verify`, {
        payment,
        paymentDetails,
      });
      return res.data;
    } catch {
      return { valid: false, reason: 'facilitator_unavailable' };
    }
  }
}

module.exports = X402Client;
