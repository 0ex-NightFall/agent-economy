'use strict';

const { log } = require('../logger/logger');

// Keyword -> agent pipeline mapping
const INTENT_PATTERNS = [
  {
    keywords: ['sentiment', 'feeling', 'mood', 'social', 'twitter', 'reddit'],
    agents: ['DataAgent', 'AnalysisAgent', 'ReportAgent'],
    categories: ['market_data', 'sentiment', 'onchain', 'report'],
    description: 'Full crypto sentiment analysis pipeline',
  },
  {
    keywords: ['price', 'market', 'ohlcv', 'chart', 'volume'],
    agents: ['DataAgent', 'ReportAgent'],
    categories: ['market_data', 'report'],
    description: 'Market data analysis',
  },
  {
    keywords: ['onchain', 'whale', 'wallet', 'flow', 'exchange'],
    agents: ['DataAgent', 'AnalysisAgent', 'ReportAgent'],
    categories: ['onchain', 'market_data', 'report'],
    description: 'On-chain analytics pipeline',
  },
  {
    keywords: ['report', 'summary', 'analyze', 'analysis'],
    agents: ['DataAgent', 'AnalysisAgent', 'ReportAgent'],
    categories: ['sentiment', 'market_data', 'report'],
    description: 'General analysis report',
  },
];

class Planner {
  /**
   * Parse user input and extract:
   * - intent (what to do)
   * - budget (how much USDC to spend)
   * - pipeline (which agents + API categories)
   */
  parse(userInput) {
    const lower = userInput.toLowerCase();

    // Extract budget
    const budgetMatch = lower.match(/budget\s+\$?([\d.]+)/);
    const budget = budgetMatch ? parseFloat(budgetMatch[1]) : null;

    // Match intent
    let matched = null;
    let highestScore = 0;
    for (const pattern of INTENT_PATTERNS) {
      const score = pattern.keywords.filter(k => lower.includes(k)).length;
      if (score > highestScore) {
        highestScore = score;
        matched = pattern;
      }
    }

    // Fallback to full pipeline
    if (!matched) {
      matched = INTENT_PATTERNS[0];
    }

    const plan = {
      rawInput:    userInput,
      budget:      budget,
      intent:      matched.description,
      agents:      matched.agents,
      categories:  matched.categories,
      matchScore:  highestScore,
    };

    log('info', 'Planner',
      `Parsed intent: "${plan.intent}"`,
      {
        reasoning: `Matched ${highestScore} keyword(s) → ` +
                   `pipeline: [${plan.agents.join(' → ')}] | ` +
                   `budget: ${budget != null ? '$' + budget + ' USDC' : 'using config default'}`
      }
    );

    return plan;
  }
}

module.exports = Planner;
