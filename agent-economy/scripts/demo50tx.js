#!/usr/bin/env node
'use strict';

require('dotenv').config();
const EthersPaymentEngine = require('../blockchain/ethersPaymentEngine');
const DecisionEngine      = require('../core/decisionEngine');
const Executor            = require('../core/executor');
const Planner             = require('../core/planner');
const Orchestrator        = require('../core/orchestrator');
const { banner, divider, log, C } = require('../logger/logger');
const config              = require('../config');
const fs                  = require('fs');
const path                = require('path');

const TASKS = [
  'Analyze crypto sentiment with budget 0.01',
  'Get market data for BTC analysis with budget 0.008',
  'Check onchain whale activity with budget 0.009',
  'Full sentiment analysis report with budget 0.01',
  'Analyze crypto market trends with budget 0.007',
  'Sentiment check for ETH with budget 0.006',
  'Onchain flow analysis with budget 0.008',
  'Generate crypto report with budget 0.01',
  'Market sentiment analysis with budget 0.009',
  'Deep crypto analysis with budget 0.01',
];

async function runDemo() {
  banner();
  console.log(`${C.cyan}${C.bold}🚀 50-TX HACKATHON DEMO — Arc Testnet${C.reset}\n`);

  const hasKey = process.env.ORCHESTRATOR_PRIVATE_KEY &&
                 process.env.ORCHESTRATOR_PRIVATE_KEY !== 'your_private_key_here';

  if (!hasKey) {
    console.log(`${C.red}❌ ORCHESTRATOR_PRIVATE_KEY not set in .env${C.reset}`);
    console.log(`${C.yellow}Add your Rabby wallet private key to .env first.${C.reset}`);
    process.exit(1);
  }

  console.log(`${C.green}🔗 LIVE MODE — sending real USDC on Arc testnet${C.reset}`);
  console.log(`${C.gray}   Address: ${process.env.ORCHESTRATOR_ADDRESS}${C.reset}\n`);

  const planner        = new Planner();
  const decisionEngine = new DecisionEngine(config.apis, config.limits.minQualityScore);
  const executor       = new Executor();

  const allTransactions = [];
  let totalSpent = 0;
  let runCount   = 0;

  while (allTransactions.length < 50) {
    const task = TASKS[runCount % TASKS.length];
    runCount++;

    divider(`Run #${runCount} — ${allTransactions.length}/50 tx`);

    const plan = planner.parse(task);
    plan.budget = plan.budget || 0.01;

    const paymentEngine = new EthersPaymentEngine({
      privateKey:    process.env.ORCHESTRATOR_PRIVATE_KEY,
      address:       process.env.ORCHESTRATOR_ADDRESS,
      initialBalance: plan.budget * 3,
      maxCostPerRun:  plan.budget,
    });

    await paymentEngine.init();

    const orchestrator = new Orchestrator(decisionEngine, paymentEngine, executor);
    await orchestrator.run(plan);

    const summary = paymentEngine.getSummary();
    allTransactions.push(...summary.transactions);
    totalSpent += summary.totalSpent;

    const onchain = summary.transactions.filter(t => t.onchain).length;
    console.log(`${C.gray}  Run ${runCount}: ${summary.transactions.length} tx (${onchain} onchain), $${summary.totalSpent.toFixed(6)} spent${C.reset}`);

    await new Promise(r => setTimeout(r, 500));
  }

  // Summary
  divider('HACKATHON DEMO SUMMARY');

  const onchainCount = allTransactions.filter(t => t.onchain).length;
  const avgCost      = totalSpent / allTransactions.length;

  console.log(`\n${C.bold}Results:${C.reset}`);
  console.log(`  Total Transactions  : ${C.cyan}${allTransactions.length}${C.reset}`);
  console.log(`  Onchain (Arc)       : ${C.green}${onchainCount}${C.reset}`);
  console.log(`  Simulated           : ${C.gray}${allTransactions.length - onchainCount}${C.reset}`);
  console.log(`  Total USDC Spent    : ${C.yellow}$${totalSpent.toFixed(6)}${C.reset}`);
  console.log(`  Avg Cost Per TX     : ${C.yellow}$${avgCost.toFixed(6)}${C.reset}`);
  console.log(`  All Under $0.01     : ${C.green}${allTransactions.every(t => t.amount <= 0.01) ? '✅ YES' : '❌ NO'}${C.reset}`);

  console.log(`\n${C.bold}Why Traditional Gas Fails:${C.reset}`);
  console.log(`  ETH mainnet gas/tx  : ~$0.50–$5.00`);
  console.log(`  Our avg payment     : $${avgCost.toFixed(6)}`);
  console.log(`  Gas overhead ratio  : ${C.red}${Math.floor(1.00 / avgCost)}x too expensive on ETH mainnet${C.reset}`);
  console.log(`  Arc nanopayments    : ${C.green}< $0.0001 gas per tx ✅${C.reset}`);

  // Print explorer links for onchain txs
  const onchainTxs = allTransactions.filter(t => t.onchain && t.txHash);
  if (onchainTxs.length > 0) {
    console.log(`\n${C.cyan}${C.bold}🔗 Sample Onchain TX Links:${C.reset}`);
    onchainTxs.slice(0, 10).forEach(tx => {
      console.log(`  ${C.blue}${tx.explorerUrl}${C.reset}`);
    });
    if (onchainTxs.length > 10) console.log(`  ${C.gray}... and ${onchainTxs.length - 10} more${C.reset}`);
  }

  // Save log
  const logPath = path.join(__dirname, '..', 'logs', 'demo50tx.json');
  fs.writeFileSync(logPath, JSON.stringify({
    timestamp:    new Date().toISOString(),
    totalTx:      allTransactions.length,
    onchainTx:    onchainCount,
    totalSpent,
    avgCostPerTx: avgCost,
    transactions: allTransactions,
  }, null, 2));

  console.log(`\n${C.green}${C.bold}✅ ${allTransactions.length} transactions logged → logs/demo50tx.json${C.reset}\n`);
}

runDemo().catch(err => {
  console.error(`${C.red}Demo failed:${C.reset}`, err.message);
  process.exit(1);
});
