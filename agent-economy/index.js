#!/usr/bin/env node
'use strict';

require('dotenv').config();
const readline = require('readline');

const config              = require('./config');
const { log, divider, banner, C } = require('./logger/logger');
const Planner             = require('./core/planner');
const DecisionEngine      = require('./core/decisionEngine');
const Executor            = require('./core/executor');
const Orchestrator        = require('./core/orchestrator');
const EthersPaymentEngine = require('./blockchain/ethersPaymentEngine');

async function main() {
  banner();

  const hasKey = process.env.ORCHESTRATOR_PRIVATE_KEY &&
                 process.env.ORCHESTRATOR_PRIVATE_KEY !== 'your_private_key_here';

  let paymentEngineFactory;

  if (hasKey) {
    console.log(`${C.green}${C.bold}🔗 LIVE MODE — Arc Testnet${C.reset}`);
    console.log(`${C.gray}   Address: ${process.env.ORCHESTRATOR_ADDRESS}${C.reset}\n`);
  } else {
    console.log(`${C.yellow}💭 SIMULATION MODE${C.reset} ${C.gray}(add ORCHESTRATOR_PRIVATE_KEY to .env for real txs)${C.reset}\n`);
  }

  // Get user input
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const question = (p) => new Promise(res => rl.question(p, res));
  const input = await question(
    `${C.cyan}${C.bold}Enter task${C.reset} ${C.gray}(e.g. "Analyze crypto sentiment with budget 0.01")${C.reset}\n> `
  );
  rl.close();

  if (!input.trim()) { console.log(`${C.red}No input. Exiting.${C.reset}`); process.exit(0); }

  divider('PLANNING PHASE');

  const planner        = new Planner();
  const decisionEngine = new DecisionEngine(config.apis, config.limits.minQualityScore);
  const executor       = new Executor();
  const plan           = planner.parse(input);

  const effectiveBudget = plan.budget != null
    ? Math.min(plan.budget, config.limits.maxCostPerRun)
    : config.limits.maxCostPerRun;
  plan.budget = effectiveBudget;

  log('info', 'Main', `Effective budget: $${effectiveBudget.toFixed(4)} USDC`, {
    reasoning: `user: $${plan.budget} | config max: $${config.limits.maxCostPerRun}`,
  });

  // Pre-flight
  divider('PRE-FLIGHT API PLAN');
  const preflightPlan = new DecisionEngine(config.apis, config.limits.minQualityScore)
    .rankPlan(plan.categories, effectiveBudget);

  let estimatedCost = 0;
  console.log(`\n${C.bold}Planned API calls:${C.reset}`);
  for (const step of preflightPlan) {
    if (step.api) {
      console.log(`  ${C.green}✓${C.reset} [${step.category.padEnd(12)}] ${C.white}${step.api.name.padEnd(22)}${C.reset} ${C.yellow}$${step.api.costUSDC.toFixed(4)}${C.reset}${C.gray} score:${step.score.toFixed(2)}${C.reset}`);
      estimatedCost += step.api.costUSDC;
    } else {
      console.log(`  ${C.red}✗${C.reset} [${step.category.padEnd(12)}] ${C.gray}SKIPPED — ${step.reason}${C.reset}`);
    }
  }
  console.log(`\n  ${C.bold}Estimated:${C.reset} ${C.yellow}$${estimatedCost.toFixed(4)} USDC${C.reset}`);
  console.log(`  ${C.bold}Mode:${C.reset}      ${hasKey ? `${C.green}ONCHAIN (Arc testnet)` : `${C.yellow}SIMULATION`}${C.reset}\n`);

  // Init payment engine
  let paymentEngine;
  if (hasKey) {
    paymentEngine = new EthersPaymentEngine({
      privateKey:    process.env.ORCHESTRATOR_PRIVATE_KEY,
      address:       process.env.ORCHESTRATOR_ADDRESS,
      initialBalance: effectiveBudget * 2,
      maxCostPerRun:  effectiveBudget,
    });
    await paymentEngine.init();
  } else {
    // Fallback to original simulated engine
    const PaymentEngine = require('./core/paymentEngine');
    paymentEngine = new PaymentEngine(
      config.wallet.initialBalanceUSDC,
      effectiveBudget
    );
  }

  const orchestrator = new Orchestrator(decisionEngine, paymentEngine, executor);
  const results      = await orchestrator.run(plan);
  orchestrator.printFinalSummary(plan, results);

  // Print explorer links
  const summary    = paymentEngine.getSummary();
  const onchainTxs = summary.transactions.filter(t => t.onchain && t.txHash);
  if (onchainTxs.length > 0) {
    console.log(`\n${C.cyan}${C.bold}🔗 Arc Testnet Explorer:${C.reset}`);
    for (const tx of onchainTxs) {
      console.log(`  ${C.blue}${tx.explorerUrl}${C.reset}`);
    }
    console.log('');
  }
}

main().catch(err => {
  console.error(`\n${C.red}${C.bold}Fatal:${C.reset}`, err.message);
  process.exit(1);
});
