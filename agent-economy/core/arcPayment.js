'use strict';

const { ethers } = require('ethers');

const RPC_URL      = process.env.ARC_RPC_URL;
const PRIVATE_KEY  = process.env.PRIVATE_KEY;
const USDC_ADDRESS = process.env.USDC_ADDRESS;
const RECEIVER     = process.env.RECEIVER;

// minimal ERC20 ABI
const ERC20_ABI = [
  "function transfer(address to, uint256 amount) returns (bool)",
  "function decimals() view returns (uint8)"
];

if (!RPC_URL || !PRIVATE_KEY || !USDC_ADDRESS || !RECEIVER) {
  throw new Error("Missing env for Arc payment");
}

const provider = new ethers.JsonRpcProvider(RPC_URL);
const wallet   = new ethers.Wallet(PRIVATE_KEY, provider);
const usdc     = new ethers.Contract(USDC_ADDRESS, ERC20_ABI, wallet);

async function sendUSDC(amountUSDC) {
  const decimals = await usdc.decimals(); // biasanya 6
  const amount   = ethers.parseUnits(amountUSDC.toString(), decimals);

  console.log(`🚀 Sending ${amountUSDC} USDC on Arc...`);

  const tx = await usdc.transfer(RECEIVER, amount);

  console.log(`⏳ TX sent: ${tx.hash}`);

  const receipt = await tx.wait(); // ⬅️ WAJIB (biar confirmed)

  if (receipt.status !== 1) {
    throw new Error("Transaction failed onchain");
  }

  console.log(`✅ Confirmed: ${tx.hash}`);

  return tx.hash;
}

module.exports = { sendUSDC };