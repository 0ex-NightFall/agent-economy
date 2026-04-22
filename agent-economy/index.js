#!/usr/bin/env node
'use strict';

const readline = require('readline');

const config        = require('./config');
const { log, divider, banner, C } = require('./logger/logger');
const Planner        = require('./core/planner');
const DecisionEngine = require('./core/decisionEngine');
const PaymentEngine  = require('./core/paymentEngine');
const Executor       = require('./core/executor');
const Orchestrator   = require('./core/orchestrator');

async function main() {
  banner();

  // Bootstrap core modules
  const planner        = new Planner();
  const decisionEngine = new DecisionEngine(config.apis, config.limits.minQualityScore);
  const executor       = new Executor();

  // Print wallet info
  console.log(`${C.bold}Wallet:${C.reset}  ${C.gray}${config.wallet.address}${C.reset}`);
  console.log(`${C.bold}Balance:${C.reset} ${C.green}$${config.wallet.initialBalanceUSDC.toFixed(4)} USDC${C.reset}`);
  console.log(`${C.bold}Max Run:${C.reset} ${C.yellow}$${config.limits.maxCostPerRun.toFixed(4)} USDC${C.reset}\n`);

  // Get user input
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  const question = (prompt) => new Promise((resolve) => rl.question(prompt, resolve));

  const input = await question(
    `${C.cyan}${C.bold}Enter task${C.reset} ${C.gray}(e.g. "Analyze crypto sentiment with budget 0.01")${C.reset}\n> `
  );
  rl.close();

  if (!input.trim()) {
    console.log(`${C.red}No input provided. Exiting.${C.reset}`);
    process.exit(0);
  }

  divider('PLANNING PHASE');

  // Parse intent and budget
  const plan = planner.parse(input);

  // Use parsed budget or fall back to config max
  const effectiveBudget = plan.budget != null
    ? Math.min(plan.budget, config.limits.maxCostPerRun)
    : config.limits.maxCostPerRun;

  plan.budget = effectiveBudget;

  log('info', 'Main',
    `Effective budget for this run: $${effectiveBudget.toFixed(4)} USDC`,
    { reasoning: `user input: ${plan.budget != null ? '$' + plan.budget : 'default'}, config max: $${config.limits.maxCostPerRun}` }
  );

  // Pre-flight: show planned API costs
  divider('PRE-FLIGHT API PLAN');
  const preflightEngine = new DecisionEngine(config.apis, config.limits.minQualityScore);
  const preflightPlan   = preflightEngine.rankPlan(plan.categories, effectiveBudget);

  let estimatedCost = 0;
  console.log(`\n${C.bold}Planned API calls:${C.reset}`);
  for (const step of preflightPlan) {
    if (step.api) {
      const scoreStr = step.score ? ` (score: ${step.score.toFixed(2)})` : '';
      console.log(
        `  ${C.green}✓${C.reset} [${step.category.padEnd(12)}] ` +
        `${C.white}${step.api.name.padEnd(22)}${C.reset} ` +
        `${C.yellow}$${step.api.costUSDC.toFixed(4)}${C.reset}${C.gray}${scoreStr}${C.reset}`
      );
      estimatedCost += step.api.costUSDC;
    } else {
      console.log(
        `  ${C.red}✗${C.reset} [${step.category.padEnd(12)}] ${C.gray}SKIPPED — ${step.reason}${C.reset}`
      );
    }
  }
  console.log(`\n  ${C.bold}Estimated total:${C.reset} ${C.yellow}$${estimatedCost.toFixed(4)} USDC${C.reset}`);

  if (estimatedCost > effectiveBudget) {
    console.log(`\n${C.red}  ⚠ Estimated cost exceeds budget. Some APIs will be downgraded or skipped at runtime.${C.reset}`);
  } else {
    console.log(`${C.green}  ✅ Fits within budget.${C.reset}`);
  }

  console.log('');

  // Initialize payment engine with effective budget
  const paymentEngine = new PaymentEngine(
    Math.min(config.wallet.initialBalanceUSDC, effectiveBudget * 2), // wallet has more funds
    effectiveBudget
  );

  const orchestrator = new Orchestrator(decisionEngine, paymentEngine, executor);

  // Execute pipeline
  const results = await orchestrator.run(plan);

  // Print final summary
  orchestrator.printFinalSummary(plan, results);
}

main().catch(err => {
  console.error(`\n${C.red}${C.bold}Fatal error:${C.reset}`, err.message);
  process.exit(1);
});
