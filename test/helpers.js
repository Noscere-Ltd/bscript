// Shared rig for the interpreter tests.
//
// interpreter.js is a renderer script: it reaches for window.bsv for the hash
// opcodes. Mirror what the main process does so the ops can run under node.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { toHashBuffer } = require('../src/main/hash-input');
const { verifySig, verifyMultiSig, sighashFor } = require('../src/main/signature');

const digest = (algorithm) => async (data) =>
  crypto.createHash(algorithm).update(toHashBuffer(data)).digest('hex');

global.window = {
  bsv: {
    sha1: digest('sha1'),
    sha256: digest('sha256'),
    ripemd160: digest('ripemd160'),
    hash256: async (data) => {
      const once = crypto.createHash('sha256').update(toHashBuffer(data)).digest();
      return crypto.createHash('sha256').update(once).digest('hex');
    },
    hash160: async (data) => {
      const once = crypto.createHash('sha256').update(toHashBuffer(data)).digest();
      return crypto.createHash('ripemd160').update(once).digest('hex');
    },
    // The signature calls go to the same module the main process uses
    verifySig: async (params) => verifySig(params),
    verifyMultiSig: async (params) => verifyMultiSig(params),
    computeSighash: async (txHex, inputIndex, prevScriptHex, satoshis, sighashType, subscriptHex) => {
      try {
        return {
          success: true,
          sighash: sighashFor(
            { txHex, inputIndex, prevScriptHex, satoshis, subscriptHex }, sighashType || 0x41)
        };
      } catch (error) {
        return { success: false, error: error.message };
      }
    }
  },
  // Imports are read from disk relative to the importing file, the way the
  // main process handlers resolve-import-path and read-import-file do. The
  // granted-directory check is left out: there is no dialog under node.
  electronAPI: {
    resolveImportPath: async (currentFilePath, importPath) => ({
      success: true,
      resolvedPath: path.resolve(path.dirname(currentFilePath), importPath)
    }),
    readImportFile: async (filePath) => {
      try {
        if (path.extname(filePath) !== '.bscript') {
          return { success: false, error: 'Imports must be .bscript files: ' + filePath };
        }
        return { success: true, content: fs.readFileSync(filePath, 'utf8'), filePath };
      } catch (error) {
        return { success: false, error: error.message };
      }
    }
  }
};

const ScriptInterpreter = require('../src/renderer/interpreter.js');

// compiler.js and push-tx-binding.js are renderer global scripts with no
// exports. Load them in the order index.html does: the compiler reads the
// binding constant the other one defines.
const renderer = (name) =>
  fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', name), 'utf8');

// The compiler goes on the global object, because interpreter.js reads it
// there the way it does in the renderer, where both are global scripts.
const { compileInstructionsToHex, disassemble, scriptHexToTokens } = new Function(
  fs.readFileSync(path.join(__dirname, '..', 'src', 'shared', 'push-data.js'), 'utf8') +
  renderer('push-tx-binding.js') + renderer('compiler.js') +
  '\nglobalThis.compileInstructionsToHex = compileInstructionsToHex;' +
  '\nreturn { compileInstructionsToHex, disassemble, scriptHexToTokens };'
)();

// A 181-byte BIP-143 preimage with recognisable field values: version 2,
// input index 1, amount 10000, sequence 0xffffffff, hashOutputs all 0xcc,
// locktime 1000, sighash type 0x41.
const PREIMAGE = '0x' + [
  '02000000',                          // nVersion
  '00'.repeat(32),                     // hashPrevouts
  '11'.repeat(32),                     // hashSequence
  'aa'.repeat(32) + '01000000',        // outpoint: txid + input index 1
  '76a914' + 'bb'.repeat(20) + '88ac', // scriptCode (25 bytes)
  '1027000000000000',                  // amount = 10000
  'ffffffff',                          // nSequence
  'cc'.repeat(32),                     // hashOutputs
  'e8030000',                          // nLocktime = 1000
  '41000000'                           // sighash type = 65
].join('');

// Build an interpreter for the opcode tests: it runs the script to the end
// and stops there, leaving the clean-stack and truthiness verdict out of the
// way. test/final-verdict.test.js covers that verdict on its own.
function opcodeInterpreter(txVersion = 1) {
  const interp = new ScriptInterpreter();
  interp.applyFinalRules = false;
  interp.txVersion = txVersion;
  return interp;
}

// Script numbers live on the stack as BigInt, because they are arbitrary
// width. The opcode tests read better with plain numbers, so the stack
// helpers narrow a value that a double holds exactly.
// ponytail: test/bigint.test.js checks the stack really holds bigints, so
// narrowing here cannot hide a slide back to doubles.
const narrow = (item) =>
  (typeof item === 'bigint' && Number.isSafeInteger(Number(item)) ? Number(item) : item);

const narrowAll = (items) => items.map(narrow);

// Run a script, asserting it succeeded, and return the interpreter.
async function exec(script, initialStack = [], txVersion = 1) {
  const assert = require('node:assert');
  const interp = opcodeInterpreter(txVersion);
  const result = await interp.run(script, initialStack);
  assert.ok(result.success, `script failed: ${result.error}`);
  return interp;
}

// Run a script and return its final stack.
async function stack(script, initialStack = [], txVersion = 1) {
  return narrowAll((await exec(script, initialStack, txVersion)).mainStack);
}

// Run a script and return the error it failed with, or null if it succeeded.
async function failure(script, initialStack = [], txVersion = 1) {
  const interp = opcodeInterpreter(txVersion);
  const result = await interp.run(script, initialStack);
  return result.success ? null : result.error;
}

// Top of stack after running a script.
async function top(script, initialStack = [], txVersion = 1) {
  const items = await stack(script, initialStack, txVersion);
  return items[items.length - 1];
}

module.exports = {
  ScriptInterpreter, PREIMAGE, opcodeInterpreter, narrow, narrowAll,
  exec, stack, failure, top,
  compileInstructionsToHex, disassemble, scriptHexToTokens
};
