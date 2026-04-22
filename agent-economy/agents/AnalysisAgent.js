'use strict';

const { log } = require('../logger/logger');

class AnalysisAgent {
  constructor(decisionEngine, paymentEngine, executor) {
    this.name           = 'AnalysisAgent';
    this.decisionEngine = decisionEngine;
    this.paymentEngine  = paymentEngine;
    this.executor       = executor;
  }

  async run(categories, context = {}) {
    log('info', this.name, `Starting — will analyze: [${categories.join(', ')}]`);

    const results = {};

    for (const category of categories) {
      if (!['sentiment'].includes(category)) continue;

      const remaining = this.paymentEngine.remainingBudget();

      log('decision', this.name,
        `Selecting API for [${category}] — remaining budget: $${remaining.toFixed(4)} USDC`
      );

      const { selected, reason } = this.decisionEngine.selectApi(category, remaining);

      if (!selected) {
        log('rejection', this.name,
          `Skipping [${category}] — no viable API`,
          { reasoning: reason }
        );
        results[category] = { skipped: true, reason };
        continue;
      }

      const payment = this.paymentEngine.pay(this.name, selected.id, selected.name, selected.costUSDC);
      if (!payment.success) {
        results[category] = { skipped: true, reason: payment.reason };
        continue;
      }

      const raw = await this.executor.call(selected, context);

      // Enrich with derived signals
      const enriched = this._deriveSignals(raw, context.marketData);

      results[category] = { data: enriched, api: selected.name, cost: selected.costUSDC };
    }

    log('info', this.name, `Completed. Analyzed ${Object.keys(results).length} categories.`);
    return results;
  }

  _deriveSignals(sentimentData, marketData) {
    const signals = { ...sentimentData };

    // Cross-reference sentiment score with market data
    if (marketData && marketData.fearGreedIndex) {
      const fgi = marketData.fearGreedIndex;
      signals.sentimentMarketAlignment =
        (sentimentData.score > 0.6 && fgi > 60) ? 'ALIGNED_BULLISH' :
        (sentimentData.score < 0.4 && fgi < 40) ? 'ALIGNED_BEARISH' :
        'DIVERGENT';

      signals.derivedNote = `Sentiment score ${sentimentData.score} vs Fear/Greed ${fgi} → ${signals.sentimentMarketAlignment}`;
    }

    return signals;
  }
}

module.exports = AnalysisAgent;
