// Fetch one transaction output from WhatsOnChain and, when it is spent, the
// transaction that spent it. Raw hex is parsed with @bsv/sdk rather than read
// from WhatsOnChain's JSON, so the script bytes and satoshis are exact.

const { assertNetwork } = require('./deploy');

const API = {
  mainnet: 'https://api.whatsonchain.com/v1/bsv/main',
  testnet: 'https://api.whatsonchain.com/v1/bsv/test'
};

// WhatsOnChain allows about three requests a second without an API key, and
// one import makes up to four, so a 429 waits and tries again
async function get(url, fetchFn, wait = (ms) => new Promise((r) => setTimeout(r, ms))) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(30000) });
    const body = await res.text();
    if (res.status === 429 && attempt < 3) {
      await wait(1000 * (attempt + 1));
      continue;
    }
    if (res.status === 429) {
      return { status: 429, body: 'WhatsOnChain is rate limiting requests. Try again in a minute.' };
    }
    return { status: res.status, body };
  }
}

async function rawTx(base, txid, fetchFn, Transaction) {
  const { status, body } = await get(`${base}/tx/${txid}/hex`, fetchFn);
  if (status === 404) throw new Error(`Transaction ${txid} was not found on WhatsOnChain`);
  if (status !== 200) throw new Error(`WhatsOnChain returned ${status} for transaction ${txid}: ${body.slice(0, 100)}`);
  const hex = body.trim();
  const tx = Transaction.fromHex(hex);
  // A reply for a different transaction would import the wrong script
  if (tx.id('hex') !== txid) throw new Error(`WhatsOnChain returned a different transaction than ${txid}`);
  return { hex, tx };
}

// Returns { lockHex, satoshis, spend } where spend is null for an unspent
// output, or { txid, vin, txHex, unlockHex, version }.
async function importOutput({ txid, vout, network }, { fetchFn = fetch, Transaction }) {
  assertNetwork(network);
  if (typeof txid !== 'string' || !/^[0-9a-f]{64}$/.test(txid)) {
    throw new Error('A txid is 64 lowercase hex characters');
  }
  if (!Number.isInteger(vout) || vout < 0) throw new Error('The output index must be a whole number');
  const base = API[network];

  const { tx } = await rawTx(base, txid, fetchFn, Transaction);
  const output = tx.outputs[vout];
  if (!output) throw new Error(`Transaction ${txid} has ${tx.outputs.length} outputs, so it has no output ${vout}`);
  const result = { lockHex: output.lockingScript.toHex(), satoshis: output.satoshis, spend: null };

  const spent = await get(`${base}/tx/${txid}/${vout}/spent`, fetchFn);
  if (spent.status === 404) return result;
  if (spent.status !== 200) {
    throw new Error(`WhatsOnChain returned ${spent.status} for the spend of ${txid}:${vout}: ${spent.body.slice(0, 100)}`);
  }
  const { txid: spendTxid, vin } = JSON.parse(spent.body);
  if (typeof spendTxid !== 'string' || !/^[0-9a-f]{64}$/.test(spendTxid) || !Number.isInteger(vin) || vin < 0) {
    throw new Error(`WhatsOnChain returned an unexpected spend for ${txid}:${vout}: ${spent.body.slice(0, 100)}`);
  }
  const spending = await rawTx(base, spendTxid, fetchFn, Transaction);
  const input = spending.tx.inputs[vin];
  // The spend has to point back at this output, or its unlocking script is not for this lock
  if (!input || input.sourceTXID !== txid || input.sourceOutputIndex !== vout) {
    throw new Error(`Transaction ${spendTxid} input ${vin} does not spend ${txid}:${vout}`);
  }
  result.spend = {
    txid: spendTxid,
    vin,
    txHex: spending.hex,
    unlockHex: input.unlockingScript.toHex(),
    version: spending.tx.version
  };
  return result;
}

module.exports = { importOutput };
