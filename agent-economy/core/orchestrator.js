'use strict';

const { log, divider, C } = require('../logger/logger');

const DataAgent     = require('../agents/DataAgent');
const AnalysisAgent = require('../agents/AnalysisAgent');
const ReportAgent   = require('../agents/ReportAgent');

class Orchestrator {
  constructor(decisionEngine, paymentEngine, executor) {
    this.decisionEngine = decisionEngine;
    this.paymentEngine  = paymentEngine;
    this.executor       = executor;

    // Agent registry
    this.agentRegistry = {
      DataAgent:     new DataAgent(decisionEngine, paymentEngine, executor),
      AnalysisAgent: new AnalysisAgent(decisionEngine, paymentEngine, executor),
      ReportAgent:   new ReportAgent(decisionEngine, paymentEngine, executor),
    };
  }

  async run(plan) {
    divider('EXECUTING PIPELINE');

    log('info', 'Orchestrator',
      `Pipeline: ${plan.agents.join(' → ')} | ` +
      `Categories: [${plan.categories.join(', ')}]`,
      { reasoning: `User task: "${plan.rawInput}"` }
    );

    const collectedData = {};
    let finalReport     = null;

    // --- Stage 1: DataAgent ---
    if (plan.agents.includes('DataAgent')) {
      divider('Stage 1 · DataAgent');
      const dataCategories = plan.categories.filter(c => ['market_data', 'onchain'].includes(c));
      const dataResults = await this.agentRegistry.DataAgent.run(dataCategories, {});

      for (const [cat, res] of Object.entries(dataResults)) {
        if (!res.skipped) collectedData[cat] = res.data;
      }
    }

    // --- Stage 2: AnalysisAgent ---
    if (plan.agents.includes('AnalysisAgent')) {
      divider('Stage 2 · AnalysisAgent');
      const analysisCategories = plan.categories.filter(c => ['sentiment'].includes(c));
      const analysisResults = await this.agentRegistry.AnalysisAgent.run(
        analysisCategories,
        { marketData: collectedData.market_data }
      );

      for (const [cat, res] of Object.entries(analysisResults)) {
        if (!res.skipped) collectedData[cat] = res.data;
      }
    }

    // --- Stage 3: ReportAgent ---
    if (plan.agents.includes('ReportAgent')) {
      divider('Stage 3 · ReportAgent');
      const reportCategories = plan.categories.filter(c => ['report'].includes(c));
      const reportResults = await this.agentRegistry.ReportAgent.run(
        reportCategories,
        collectedData
      );

      if (reportResults.report && !reportResults.report.skipped) {
        finalReport = reportResults.report.data;
      }
    }

    return { collectedData, finalReport };
  }

  printFinalSummary(plan, results) {
    const summary = this.paymentEngine.getSummary();

    divider('FINAL RESULTS');

    // Print the report if we got one
    if (results.finalReport) {
      const r = results.finalReport;
      console.log(`\n${C.bold}${C.white}📋 ${r.title || 'Analysis Report'}${C.reset}\n`);

      if (r.executiveSummary) {
        console.log(`${C.cyan}Executive Summary:${C.reset}`);
        console.log(`  ${r.executiveSummary}\n`);
      }

      if (r.keyFindings) {
        console.log(`${C.cyan}Key Findings:${C.reset}`);
        r.keyFindings.forEach(f => console.log(`  • ${f}`));
        console.log('');
      }

      if (r.riskFactors) {
        console.log(`${C.yellow}Risk Factors:${C.reset}`);
        r.riskFactors.forEach(f => console.log(`  ⚠ ${f}`));
        console.log('');
      }

      if (r.recommendation) {
        console.log(`${C.green}${C.bold}Recommendation: ${r.recommendation}${C.reset}`);
        console.log(`${C.gray}Confidence: ${r.confidence}${C.reset}\n`);
      }
    }

    // Payment summary
    divider('PAYMENT SUMMARY');

    console.log(`\n${C.bold}Transaction Log:${C.reset}`);
    summary.transactions.forEach((tx, i) => {
  const isOnchain = tx.txHash ? true : false;

  console.log(
    `  ${C.gray}${i + 1}.${C.reset} ${C.yellow}$${tx.amount.toFixed(4)} USDC${C.reset}  ` +
    `${C.white}${tx.apiName.padEnd(22)}${C.reset}  ` +
    `${C.gray}[${tx.agent}]${C.reset} ` +
    `${isOnchain ? C.green + '[ONCHAIN]' : C.yellow + '[SIM]'}${C.reset}`
  );

  if (tx.txHash) {
    console.log(
      `     ${C.blue}↳ https://explorer.arc.testnet.circle.com/tx/${tx.txHash}${C.reset}`
    );
  } else {
    console.log(
      `     ${C.gray}↳ ${tx.id}${C.reset}`
    );
  }
});

    const onchainCount = summary.transactions.filter(t => t.txHash).length;

    console.log(`\n${C.cyan}Onchain Transactions:${C.reset} ${onchainCount}`);
    console.log(`\n${C.bold}Budget Summary:${C.reset}`);
    console.log(`  Initial Balance : ${C.white}$${summary.initialBalance.toFixed(4)} USDC${C.reset}`);
    console.log(`  Total Spent     : ${C.yellow}$${summary.totalSpent.toFixed(4)} USDC${C.reset}`);
    console.log(`  Remaining       : ${C.green}$${summary.finalBalance.toFixed(4)} USDC${C.reset}`);
    console.log(`  Max Per Run     : ${C.gray}$${summary.maxCostPerRun.toFixed(4)} USDC${C.reset}`);

    const budgetUtilization = ((summary.totalSpent / plan.budget) * 100).toFixed(1);
    console.log(`  Budget Used     : ${C.cyan}${budgetUtilization}% of task budget${C.reset}`);

    if (summary.underBudget) {
      console.log(`\n${C.green}${C.bold}  ✅ Task completed under budget!${C.reset}\n`);
    } else {
      console.log(`\n${C.red}${C.bold}  ⚠️  Budget limit reached${C.reset}\n`);
    }

    log('summary', 'Orchestrator',
      `Run complete — spent $${summary.totalSpent.toFixed(4)} / $${plan.budget} USDC`,
      { reasoning: `${summary.transactions.length} API calls, ${budgetUtilization}% budget utilization` }
    );
  }
}

module.exports = Orchestrator;
