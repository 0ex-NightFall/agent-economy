const express = require('express');

console.log("🚀 server starting...");

const config        = require('./config');
const Planner        = require('./core/planner');
const DecisionEngine = require('./core/decisionEngine');
const PaymentEngine  = require('./core/paymentEngine');
const Executor       = require('./core/executor');
const Orchestrator   = require('./core/orchestrator');

const app = express();

/* =========================
   🔥 REAL-TIME LOG SYSTEM
========================= */

let clients = [];

app.get('/logs', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  clients.push(res);

  req.on('close', () => {
    clients = clients.filter(c => c !== res);
  });
});

function sendLog(message) {
  clients.forEach(client => {
    client.write(`data: ${message}\n\n`);
  });
}

// 🔥 penting biar bisa dipakai di paymentEngine dll
global.sendLog = sendLog;


/* =========================
   🧠 MIDDLEWARE
========================= */

app.use(express.json());
app.use(express.static('web'));


/* =========================
   🧪 TEST
========================= */

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});


/* =========================
   🚀 MAIN RUN ENDPOINT
========================= */

app.post('/run', async (req, res) => {
  console.log("🔥 /run called");

  try {
    const input = req.body.input;

    if (!input) {
      return res.json({
        success: false,
        error: "No input provided"
      });
    }

    sendLog("🧠 Parsing task...");

    const planner = new Planner();
    const decisionEngine = new DecisionEngine(
      config.apis,
      config.limits.minQualityScore
    );
    const executor = new Executor();

    const plan = planner.parse(input);
    const budget = plan.budget || config.limits.maxCostPerRun;

    sendLog(`💰 Budget allocated: $${budget}`);

    const paymentEngine = new PaymentEngine(
      config.wallet.initialBalanceUSDC,
      budget
    );

    const orchestrator = new Orchestrator(
      decisionEngine,
      paymentEngine,
      executor
    );

    sendLog("⚡ Running agents...");

    const results = await orchestrator.run(plan);

    sendLog("📊 Generating report...");
    sendLog("✅ Done");

    res.json({
      success: true,
      result: results,
      remainingBalance: paymentEngine.balance,
      wallet: config.wallet.address
    });

  } catch (err) {
    console.error(err);

    sendLog("❌ Error: " + err.message);

    res.json({
      success: false,
      error: err.message
    });
  }
});


/* =========================
   🌐 START SERVER
========================= */

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🌐 Running on http://localhost:${PORT}`);
});