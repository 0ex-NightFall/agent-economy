'use strict';

const { log } = require('../logger/logger');

class ReportAgent {
  constructor(decisionEngine, paymentEngine, executor) {
    this.name           = 'ReportAgent';
    this.decisionEngine = decisionEngine;
    this.paymentEngine  = paymentEngine;
    this.executor       = executor;
  }

  async run(categories, context = {}) {
    log('info', this.name, `Starting — synthesizing collected data into report`);

    const results = {};

    for (const category of categories) {
      if (!['report'].includes(category)) continue;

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

      const report = await this.executor.call(selected, { collectedData: context });
      results[category] = { data: report, api: selected.name, cost: selected.costUSDC };
    }

    log('info', this.name, `Completed report generation.`);
    return results;
  }
}

module.exports = ReportAgent;
