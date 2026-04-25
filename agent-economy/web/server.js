'use strict';

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const express  = require('express');
const path     = require('path');
const fs       = require('fs');

const config         = require('../config');
const Planner        = require('../core/planner');
const DecisionEngine = require('../core/decisionEngine');
const Executor       = require('../core/executor');
const Orchestrator   = require('../core/orchestrator');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── GET /api/status ───────────────────────────────────────────────────────
app.get('/api/status', (req, res) => {
  const hasKey = !!(process.env.ORCHESTRATOR_PRIVATE_KEY &&
    process.env.ORCHESTRATOR_PRIVATE_KEY !== 'your_private_key_here');

  const logsPath = path.join(__dirname, '..', 'logs', 'demo50tx.json');
  let txStats = null;
  if (fs.existsSync(logsPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(logsPath, 'utf8'));
      txStats = {
        totalTx:    data.totalTx,
        onchainTx:  data.onchainTx,
        totalSpent: data.totalSpent,
        avgCost:    data.avgCostPerTx,
        timestamp:  data.timestamp,
        sampleTxs:  (data.transactions || [])
          .filter(t => t.onchain && t.txHash)
          .slice(0, 5)
          .map(t => ({ hash: t.txHash, amount: t.amount, agent: t.agent, api: t.apiName })),
      };
    } catch {}
  }

  res.json({
    mode:    hasKey ? 'live' : 'simulation',
    address: process.env.ORCHESTRATOR_ADDRESS || null,
    network: 'Arc Testnet',
    chainId: 5042002,
    rpc:     process.env.ARC_RPC_URL || 'https://rpc.testnet.arc.network',
    txStats,
  });
});

// ── POST /api/run ─────────────────────────────────────────────────────────
app.post('/api/run', async (req, res) => {
  const { task } = req.body;
  if (!task) return res.status(400).json({ error: 'task is required' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const send = (type, data) => res.write(`data: ${JSON.stringify({ type, ...data })}\n\n`);

  try {
    const planner        = new Planner();
    const decisionEngine = new DecisionEngine(config.apis, config.limits.minQualityScore);
    const executor       = new Executor();

    const plan = planner.parse(task);
    const effectiveBudget = plan.budget != null
      ? Math.min(plan.budget, config.limits.maxCostPerRun)
      : config.limits.maxCostPerRun;
    plan.budget = effectiveBudget;

    send('plan', { intent: plan.intent, budget: effectiveBudget, agents: plan.agents, categories: plan.categories });

    // Pre-flight
    const preflightPlan = new DecisionEngine(config.apis, config.limits.minQualityScore)
      .rankPlan(plan.categories, effectiveBudget);

    send('preflight', { steps: preflightPlan.map(s => ({
      category: s.category,
      api:      s.api ? s.api.name : null,
      cost:     s.api ? s.api.costUSDC : null,
      score:    s.score || null,
      skipped:  !s.api,
      reason:   s.reason || null,
    }))});

    // Init payment engine
    let paymentEngine;
    const hasKey = !!(process.env.ORCHESTRATOR_PRIVATE_KEY &&
      process.env.ORCHESTRATOR_PRIVATE_KEY !== 'your_private_key_here');

    if (hasKey) {
      const EthersPaymentEngine = require('../blockchain/ethersPaymentEngine');
      paymentEngine = new EthersPaymentEngine({
        privateKey:    process.env.ORCHESTRATOR_PRIVATE_KEY,
        address:       process.env.ORCHESTRATOR_ADDRESS,
        initialBalance: effectiveBudget * 2,
        maxCostPerRun:  effectiveBudget,
      });
      await paymentEngine.init();
      send('wallet', { mode: 'live', address: process.env.ORCHESTRATOR_ADDRESS, balance: paymentEngine.balance });
    } else {
      const PaymentEngine = require('../core/paymentEngine');
      paymentEngine = new PaymentEngine(config.wallet.initialBalanceUSDC, effectiveBudget);
      send('wallet', { mode: 'simulation', balance: config.wallet.initialBalanceUSDC });
    }

    // Monkey-patch payment engine to stream events
    const origPay = paymentEngine.pay.bind(paymentEngine);
    paymentEngine.pay = async (agent, apiId, apiName, cost) => {
      const result = await origPay(agent, apiId, apiName, cost);
      send('payment', {
        agent, apiId, apiName, cost,
        success: result.success,
        txHash:  result.tx?.txHash || null,
        onchain: result.tx?.onchain || false,
        balance: paymentEngine.balance,
        reason:  result.reason || null,
      });
      return result;
    };

    // Run pipeline
    send('stage', { stage: 1, name: 'DataAgent' });
    const orchestrator = new Orchestrator(decisionEngine, paymentEngine, executor);

    // Patch orchestrator to emit stage events
    const origRun = orchestrator.run.bind(orchestrator);
    let stageNum = 0;
    const stages = ['DataAgent', 'AnalysisAgent', 'ReportAgent'];
    const results = await origRun(plan);

    const summary = paymentEngine.getSummary();
    send('complete', {
      totalSpent:  summary.totalSpent,
      finalBalance: summary.finalBalance,
      txCount:     summary.transactions.length,
      onchainCount: summary.onchainTxCount || 0,
      underBudget: summary.underBudget,
      transactions: summary.transactions,
      report: results.finalReport,
    });

  } catch (err) {
    send('error', { message: err.message });
  }

  res.end();
});

// ── GET /api/txlog ────────────────────────────────────────────────────────
app.get('/api/txlog', (req, res) => {
  const logsPath = path.join(__dirname, '..', 'logs', 'demo50tx.json');
  if (!fs.existsSync(logsPath)) return res.json({ transactions: [] });
  try {
    const data = JSON.parse(fs.readFileSync(logsPath, 'utf8'));
    res.json(data);
  } catch {
    res.status(500).json({ error: 'Could not read tx log' });
  }
});

app.listen(PORT, () => {
  console.log(`\n🌐 Agent Economy Web UI running at http://localhost:${PORT}\n`);
});