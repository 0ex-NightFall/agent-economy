'use strict';

const { log } = require('../logger/logger');

// Mock data generators per API category
const MOCK_RESPONSES = {
  'sentiment-premium': () => ({
    overall: 'BULLISH',
    score: 0.73,
    breakdown: { twitter: 0.78, reddit: 0.65, telegram: 0.76 },
    whaleSignal: 'accumulation',
    dominantNarrative: 'ETF inflows + Fed pivot speculation driving positive sentiment',
    confidence: 'HIGH',
  }),
  'sentiment-mid': () => ({
    overall: 'BULLISH',
    score: 0.61,
    breakdown: { twitter: 0.64, news: 0.58 },
    confidence: 'MEDIUM',
  }),
  'sentiment-budget': () => ({
    overall: 'NEUTRAL',
    score: 0.52,
    confidence: 'LOW',
  }),
  'market-premium': () => ({
    btc: { price: 67420.5, change24h: 2.3, volume24h: '28.4B', liquidations: '142M long' },
    eth: { price: 3512.8, change24h: 1.8, volume24h: '11.2B' },
    dominance: { btc: 54.2, eth: 17.1 },
    fearGreedIndex: 72,
    openInterest: '24.1B',
  }),
  'market-mid': () => ({
    btc: { price: 67380.0, change24h: 2.2, volume24h: '28.1B' },
    eth: { price: 3508.0, change24h: 1.7 },
    fearGreedIndex: 71,
  }),
  'market-budget': () => ({
    btc: { price: 67200.0, change24h: 2.1 },
    eth: { price: 3500.0, change24h: 1.5 },
  }),
  'onchain-premium': () => ({
    smartMoneyFlow: '+$420M net inflow (last 24h)',
    exchangeOutflows: '18,200 BTC left exchanges',
    whaleWallets: { accumulating: 234, distributing: 87 },
    supplyOnExchanges: '11.2%',
    longTermHolders: 'increasing',
    signal: 'STRONGLY_BULLISH',
  }),
  'onchain-mid': () => ({
    exchangeOutflows: '17,800 BTC',
    whaleActivity: 'moderate accumulation',
    signal: 'BULLISH',
  }),
  'onchain-budget': () => ({
    txVolume24h: '320K transactions',
    signal: 'NEUTRAL',
  }),
  'report-premium': () => ({
    title: 'Crypto Sentiment Analysis Report',
    executiveSummary: 'Market signals are broadly bullish. Smart money accumulation, positive sentiment across social channels, and significant exchange outflows suggest a constructive near-term outlook.',
    keyFindings: [
      'Social sentiment score 0.73 — above 30-day average of 0.58',
      'BTC whale wallets in net accumulation mode',
      '18,200 BTC left exchanges — supply squeeze forming',
      'Fear & Greed Index at 72 (Greed zone)',
    ],
    riskFactors: ['Liquidation cascade risk above $70K', 'Macro uncertainty if CPI surprises'],
    recommendation: 'MODERATE BULLISH — scale in with defined risk',
    confidence: 'HIGH',
  }),
  'report-budget': () => ({
    title: 'Crypto Sentiment Summary',
    summary: 'Sentiment is moderately bullish based on available signals.',
    recommendation: 'CAUTIOUSLY BULLISH',
    confidence: 'MEDIUM',
  }),
};

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

class Executor {
  async call(api, inputData = {}) {
    log('execution', 'Executor',
      `Calling "${api.name}" (${api.provider}) — simulating ${api.latencyMs}ms latency`,
      { reasoning: `endpoint: ${api.id} | input keys: ${Object.keys(inputData).join(', ') || 'none'}` }
    );

    await sleep(api.latencyMs);

    const generator = MOCK_RESPONSES[api.id];
    if (!generator) {
      throw new Error(`No mock data registered for API id: ${api.id}`);
    }

    const result = generator();

    log('execution', 'Executor',
      `"${api.name}" responded successfully`,
      { reasoning: `returned ${Object.keys(result).length} data fields` }
    );

    return result;
  }
}

module.exports = Executor;
