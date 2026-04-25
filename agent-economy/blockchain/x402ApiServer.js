'use strict';

const express = require('express');
const { log } = require('../logger/logger');

/**
 * x402 API Server
 *
 * Simulates API provider endpoints that require x402 USDC payment.
 * In production these would be real third-party APIs.
 * This server:
 * 1. Returns 402 with payment details on first hit
 * 2. Validates X-Payment header
 * 3. Returns data on valid payment
 */

const MOCK_DATA = {
  '/api/sentiment': {
    cost: '0.002',
    data: { overall: 'BULLISH', score: 0.73, source: 'SentimentBase', confidence: 'MEDIUM' },
  },
  '/api/sentiment/premium': {
    cost: '0.005',
    data: { overall: 'BULLISH', score: 0.78, whaleSignal: 'accumulation', source: 'CryptoMind Pro', confidence: 'HIGH' },
  },
  '/api/market': {
    cost: '0.0015',
    data: { btc: { price: 67420, change24h: 2.3 }, eth: { price: 3512, change24h: 1.8 }, source: 'PriceStream' },
  },
  '/api/market/premium': {
    cost: '0.004',
    data: { btc: { price: 67420, change24h: 2.3, liquidations: '142M' }, fearGreedIndex: 72, source: 'CoinOracle Pro' },
  },
  '/api/onchain': {
    cost: '0.002',
    data: { exchangeOutflows: '17800 BTC', signal: 'BULLISH', source: 'ChainWatch' },
  },
  '/api/report': {
    cost: '0.0008',
    data: {
      title: 'Crypto Sentiment Report',
      recommendation: 'MODERATELY BULLISH',
      confidence: 'MEDIUM',
      source: 'SummaryBot',
    },
  },
};

// Track paid sessions (in production: use facilitator verification)
const paidSessions = new Set();

function createX402Server(port = 3402) {
  const app = express();
  app.use(express.json());

  // Provider wallet address (would be real in production)
  const PROVIDER_ADDRESS = process.env.ORCHESTRATOR_ADDRESS || '0xPROVIDER_DEMO';
  const CHAIN_ID = '2424'; // Arc testnet

  // ── x402 payment middleware ─────────────────────────────────────────────
  function requirePayment(endpoint) {
    return (req, res, next) => {
      const paymentHeader = req.headers['x-payment'];

      if (!paymentHeader) {
        // Return 402 with payment requirements
        return res.status(402).json({
          x402Version: 1,
          error: 'Payment Required',
          accepts: [{
            scheme:    'exact',
            network:   `eip155:${CHAIN_ID}`,
            maxAmount: MOCK_DATA[endpoint].cost,
            currency:  'USDC',
            resource:  `http://localhost:${port}${endpoint}`,
            recipient: PROVIDER_ADDRESS,
            extra: {
              name:        'Agent Economy API',
              description: `Access to ${endpoint}`,
            },
          }],
        });
      }

      // Validate payment header
      try {
        const payment = JSON.parse(paymentHeader);
        const sessionKey = `${payment.payload?.nonce || payment.nonce}-${endpoint}`;

        if (paidSessions.has(sessionKey)) {
          return res.status(402).json({ error: 'Payment already used (replay)' });
        }

        // In production: verify with facilitator
        // For demo: accept any signed payment
        paidSessions.add(sessionKey);

        res.set('X-Payment-Receipt', `receipt-${Date.now()}`);
        res.set('X-Payment-Amount',  MOCK_DATA[endpoint].cost);
        res.set('X-Payment-Network', `eip155:${CHAIN_ID}`);
        next();
      } catch (e) {
        return res.status(400).json({ error: 'Invalid X-Payment header' });
      }
    };
  }

  // ── Routes ───────────────────────────────────────────────────────────────
  for (const [endpoint, config] of Object.entries(MOCK_DATA)) {
    app.get(endpoint, requirePayment(endpoint), (req, res) => {
      log('execution', 'X402Server',
        `Served ${endpoint} for $${config.cost} USDC`,
        { cost: parseFloat(config.cost), reasoning: 'x402 payment verified' }
      );
      res.json({ success: true, ...config.data, _cost: config.cost, _currency: 'USDC' });
    });
  }

  // ── Health ────────────────────────────────────────────────────────────────
  app.get('/health', (_, res) => res.json({ status: 'ok', endpoints: Object.keys(MOCK_DATA) }));

  const server = app.listen(port, () => {
    log('info', 'X402Server', `x402 API server running on port ${port}`, {
      reasoning: `${Object.keys(MOCK_DATA).length} paid endpoints available`,
    });
  });

  return server;
}

module.exports = { createX402Server };
