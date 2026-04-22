'use strict';

const { log } = require('../logger/logger');

class DataAgent {
  constructor(decisionEngine, paymentEngine, executor) {
    this.name           = 'DataAgent';
    this.decisionEngine = decisionEngine;
    this.paymentEngine  = paymentEngine;
    this.executor       = executor;
  }

  async run(categories, context = {}) {
    log('info', this.name, `Starting — will fetch: [${categories.join(', ')}]`);

    const results = {};

    for (const category of categories) {
      // Skip non-data categories
      if (!['market_data', 'onchain'].includes(category)) continue;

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

      // Attempt payment
      const payment = this.paymentEngine.pay(this.name, selected.id, selected.name, selected.costUSDC);
      if (!payment.success) {
        results[category] = { skipped: true, reason: payment.reason };
        continue;
      }

      // Execute
      const data = await this.executor.call(selected, context);
      results[category] = { data, api: selected.name, cost: selected.costUSDC };
    }

    log('info', this.name, `Completed. Fetched ${Object.keys(results).length} categories.`);
    return results;
  }
}

module.exports = DataAgent;
