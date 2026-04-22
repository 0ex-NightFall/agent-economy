'use strict';

const { log } = require('../logger/logger');

class DecisionEngine {
  constructor(allApis, minQualityScore) {
    this.allApis        = allApis;  // full apis.json object
    this.minQualityScore = minQualityScore;
  }

  /**
   * Select the best API for a category given a budget ceiling.
   * Score = quality / (costUSDC * 1000)  — higher is better
   * Filters out: APIs exceeding budget OR below min quality
   */
  selectApi(category, remainingBudget) {
    const candidates = this.allApis[category];
    if (!candidates || candidates.length === 0) {
      throw new Error(`No APIs registered for category: ${category}`);
    }

    const rejected  = [];
    const eligible  = [];

    for (const api of candidates) {
      if (api.costUSDC > remainingBudget) {
        rejected.push({ api, reason: `cost $${api.costUSDC.toFixed(4)} > remaining budget $${remainingBudget.toFixed(4)}` });
        continue;
      }
      if (api.quality < this.minQualityScore) {
        rejected.push({ api, reason: `quality ${api.quality} < minimum ${this.minQualityScore}` });
        continue;
      }
      const score = api.quality / (api.costUSDC * 1000);
      eligible.push({ api, score });
    }

    // Log all rejections
    for (const { api, reason } of rejected) {
      log('rejection', 'DecisionEngine',
        `"${api.name}" (${api.provider}) rejected`,
        { cost: api.costUSDC, reasoning: `API rejected because ${reason}` }
      );
    }

    if (eligible.length === 0) {
      return { selected: null, reason: `No eligible APIs in category "${category}" within budget $${remainingBudget.toFixed(4)}` };
    }

    // Sort by score descending
    eligible.sort((a, b) => b.score - a.score);
    const best = eligible[0];

    log('decision', 'DecisionEngine',
      `Selected "${best.api.name}" for [${category}] — score ${best.score.toFixed(2)}`,
      {
        cost: best.api.costUSDC,
        reasoning: `score = quality(${best.api.quality}) / price(${best.api.costUSDC}) = ${best.score.toFixed(2)}; ` +
                   `${eligible.length} eligible, ${rejected.length} rejected`
      }
    );

    return { selected: best.api, score: best.score, eligibleCount: eligible.length, rejectedCount: rejected.length };
  }

  /**
   * Rank all categories' best options given a budget — used by planner
   */
  rankPlan(categories, remainingBudget) {
    const plan = [];
    let rollingBudget = remainingBudget;

    for (const cat of categories) {
      const result = this.selectApi(cat, rollingBudget);
      if (result.selected) {
        plan.push({ category: cat, api: result.selected, score: result.score });
        rollingBudget -= result.selected.costUSDC;
      } else {
        plan.push({ category: cat, api: null, reason: result.reason });
      }
    }

    return plan;
  }
}

module.exports = DecisionEngine;
