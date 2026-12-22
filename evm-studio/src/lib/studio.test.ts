import test from 'node:test';
import assert from 'node:assert/strict';
import { runSecurityAudit } from './securityAuditor';
import { runCodeDoctor, applyAllSpellingFixes } from './codeDoctor';
import { generateTestContract, refactorContract } from './testGenerator';
import { mineGenesisAndSeedChain, deployContractOnChain, executeContractCall, createMultisigProposal, confirmAndMaybeExecuteMultisig } from './localEvm';
import { computeMerkleProof, validateGroth16Inputs } from './zkEngine';
import { analyzeBytecode, disassembleBytecode } from './bytecodeAnalyzer';
import { SOLIDITY_VERSIONS, EVM_VERSIONS, detectPragmaVersion, resolveAutoEvmVersion } from './solidityVersions';
import { estimateDeploymentGas, flattenSoliditySources, encodeAbiCall, decodeAbiCall } from './solidityUtils';
import { SEED_FILES } from '../data/seedWorkspace';

test('securityAuditor detects SWC-107 reentrancy, tx.origin, unchecked send, and missing access control on VulnerableBank', () => {
  const bank = SEED_FILES.find((f) => f.name === 'VulnerableBank.sol')!;
  const report = runSecurityAudit(bank.content, bank.path);
  const swcIds = new Set(report.findings.map((f) => f.swcId));
  assert.ok(swcIds.has('SWC-107'), 'Should detect Reentrancy');
  assert.ok(swcIds.has('SWC-115'), 'Should detect tx.origin');
  assert.ok(swcIds.has('SWC-104'), 'Should detect unchecked send');
  assert.ok(swcIds.has('SWC-105'), 'Should detect missing access control');
  assert.ok(report.metrics.securityScore < 60, 'Vulnerable contract should score below 60');
});

test('securityAuditor scores clean StudioToken significantly higher than VulnerableBank', () => {
  const bank = runSecurityAudit(SEED_FILES.find((f) => f.name === 'VulnerableBank.sol')!.content);
  const token = runSecurityAudit(SEED_FILES.find((f) => f.name === 'StudioToken.sol')!.content);
  assert.ok(token.metrics.securityScore > bank.metrics.securityScore);
  assert.equal(token.summary.Critical, 0);
});

test('codeDoctor catches spelling typos, suspicious markers, and applies auto-fixes', () => {
  const broken = `pragma solidity 0.8.24;\ncontract Demo {\n  // TODO fix this later\n  fuction foo() pubilc {\n    requier(msg.sneder != address(0));\n  }\n}`;
  const diags = runCodeDoctor(broken);
  assert.ok(diags.some((d) => d.badToken === 'fuction' && d.replacement === 'function'));
  assert.ok(diags.some((d) => d.badToken === 'pubilc' && d.replacement === 'public'));
  assert.ok(diags.some((d) => d.badToken === 'TODO'));
  const fixed = applyAllSpellingFixes(broken);
  assert.ok(fixed.fixedCount >= 4);
  assert.ok(fixed.code.includes('function foo() public'));
});

test('testGenerator creates independent test contract and refactor improves security', () => {
  const bank = SEED_FILES.find((f) => f.name === 'VulnerableBank.sol')!;
  const report = runSecurityAudit(bank.content, bank.path);
  const testCode = generateTestContract(bank.content, report, bank.path);
  assert.ok(testCode.includes('VulnerableBankSecurityTest'));
  assert.ok(testCode.includes('test_SWC107_ReentrancyProtection'));

  const r1 = refactorContract(bank.content, 'cei-reentrancy');
  const r2 = refactorContract(r1.code, 'fix-tx-origin');
  const updatedReport = runSecurityAudit(r2.code, bank.path);
  assert.ok(!updatedReport.findings.some((f) => f.swcId === 'SWC-107'));
  assert.ok(!updatedReport.findings.some((f) => f.swcId === 'SWC-115'));
});

test('localEvm seeds blocks, deploys contracts, executes ERC20/NFT & MultiSig lifecycle', () => {
  const state0 = mineGenesisAndSeedChain(31337);
  assert.ok(state0.blocks.length >= 5);
  assert.ok(state0.transactions.some((t) => t.tokenTransfers.some((tt) => tt.standard === 'ERC20')));
  assert.ok(state0.transactions.some((t) => t.tokenTransfers.some((tt) => tt.standard === 'ERC721')));

  const dep = deployContractOnChain(state0, {
    fromIndex: 0,
    contractName: 'TestVault',
    file: 'contracts/TestVault.sol',
    abi: [{ type: 'function', name: 'deposit', stateMutability: 'payable', inputs: [] }],
    bytecode: '6080604052',
    valueEth: '0',
  });
  const callRes = executeContractCall(dep.state, {
    fromIndex: 0,
    contractAddress: dep.contract.address,
    methodName: 'deposit',
    args: [],
    valueEth: '1.5',
  });
  assert.equal(callRes.tx.status, 'success');
  assert.equal(callRes.state.contracts[0].balanceEth, '1.5000');

  const ms1 = createMultisigProposal(callRes.state, 0, callRes.state.accounts[2].address, '0.5', 'Audit payout');
  const ms2 = confirmAndMaybeExecuteMultisig(ms1, ms1.multisigProposals[0].id, 1, true);
  assert.equal(ms2.multisigProposals[0].executed, true);
});

test('zkEngine computes verifiable keccak256 Merkle proofs and validates Groth16 signals', () => {
  const proof = computeMerkleProof(['alice:100', 'bob:200', 'carol:300', 'dave:400'], 1);
  assert.equal(proof.verified, true);
  assert.ok(proof.proof.length > 0);

  const ok = validateGroth16Inputs('42', '123456', '789012');
  assert.equal(ok.valid, true);
  const bad = validateGroth16Inputs('0', '0', '10');
  assert.equal(bad.valid, false);
});

test('bytecodeAnalyzer disassembles opcodes, detects CBOR metadata, risky opcodes, and EIP limits', () => {
  // PUSH1 0x80 PUSH1 0x40 MSTORE ORIGIN CALLER SELFDESTRUCT + IPFS CBOR trailer
  const runtimeHex = '0x60806040523233ffa2646970667358221220' + 'ab'.repeat(32) + '64736f6c63430008180033';
  const creationHex = '0x6001600201' + runtimeHex.slice(2);

  const dis = disassembleBytecode(runtimeHex, 20);
  assert.ok(dis.instructions.length >= 6);
  assert.equal(dis.instructions[0].opcode, 'PUSH1');
  assert.equal(dis.instructions[0].operand, '0x80');
  assert.equal(dis.instructions[3].opcode, 'ORIGIN');

  const analysis = analyzeBytecode(creationHex, runtimeHex);
  assert.equal(analysis.cborDetected, true);
  assert.ok(analysis.cborTrailerHex?.startsWith('0xa264697066735822'));
  assert.ok(analysis.creationBytes > analysis.runtimeBytes);
  assert.equal(analysis.constructorOverheadBytes, 5);
  assert.ok(analysis.riskyOpcodes.some((r) => r.opcode === 'SELFDESTRUCT' && r.severity === 'Critical'));
  assert.ok(analysis.riskyOpcodes.some((r) => r.opcode === 'ORIGIN' && r.severity === 'High'));
  assert.equal(analysis.overEip170, false);
  assert.equal(analysis.overEip3860, false);
});

test('solidityVersions exposes complete 106-release catalog (0.4.0-0.9.0) and auto EVM mapping', () => {
  assert.equal(SOLIDITY_VERSIONS.length, 106);
  assert.equal(SOLIDITY_VERSIONS[0].version, '0.9.0');
  assert.ok(SOLIDITY_VERSIONS.some((v) => v.version === '0.8.39'));
  assert.ok(SOLIDITY_VERSIONS.some((v) => v.version === '0.8.31'));
  assert.ok(SOLIDITY_VERSIONS.some((v) => v.version === '0.8.1'));
  assert.ok(SOLIDITY_VERSIONS.some((v) => v.version === '0.7.3'));
  assert.ok(SOLIDITY_VERSIONS.some((v) => v.version === '0.6.4'));
  assert.ok(SOLIDITY_VERSIONS.some((v) => v.version === '0.5.9'));
  assert.equal(SOLIDITY_VERSIONS[SOLIDITY_VERSIONS.length - 1].version, '0.4.0');
  assert.ok(EVM_VERSIONS.includes('cancun'));
  assert.equal(EVM_VERSIONS.includes('homestead' as never), false);
  assert.equal(resolveAutoEvmVersion('0.8.39'), 'cancun');
  assert.equal(resolveAutoEvmVersion('0.8.20'), 'shanghai');
  assert.equal(resolveAutoEvmVersion('0.4.26'), 'constantinople');
  assert.equal(detectPragmaVersion('pragma solidity ^0.8.24;\ncontract A {}'), '0.8.24');
  assert.equal(detectPragmaVersion('pragma solidity >=0.6.12 <0.9.0;'), '0.6.12');
  assert.equal(detectPragmaVersion('pragma solidity =0.8.39;'), '0.8.39');
  assert.equal(detectPragmaVersion('contract NoPragma {}'), null);
});

test('solidityUtils estimates deployment gas, flattens imports, and encodes/decodes ABI calldata', () => {
  const est = estimateDeploymentGas('0x608060405200', 4, 15);
  assert.ok(est.totalGas > 32000);
  assert.ok(Number(est.estimatedEth) > 0);

  const flattened = flattenSoliditySources('contracts/Main.sol', [
    { id: '1', path: 'contracts/Lib.sol', name: 'Lib.sol', folder: 'contracts', language: 'solidity', content: '// SPDX-License-Identifier: MIT\npragma solidity ^0.8.24;\nlibrary Lib { function x() internal pure returns (uint256) { return 7; } }', updatedAt: 0 },
    { id: '2', path: 'contracts/Main.sol', name: 'Main.sol', folder: 'contracts', language: 'solidity', content: '// SPDX-License-Identifier: MIT\npragma solidity ^0.8.24;\nimport "./Lib.sol";\ncontract Main {}', updatedAt: 0 },
  ]);
  assert.equal(flattened.includedFiles.length, 2);
  assert.ok(flattened.flattened.includes('library Lib'));
  assert.ok(!flattened.flattened.includes('import "./Lib.sol"'));

  const encoded = encodeAbiCall('transfer(address,uint256)', '0x70997970C51812dc3A010C7d01b50e0d17dc79C8,1000000000000000000');
  assert.equal(encoded.ok, true);
  if (encoded.ok) {
    assert.equal(encoded.selector, '0xa9059cbb');
    const decoded = decodeAbiCall('transfer(address,uint256)', encoded.calldata);
    assert.equal(decoded.ok, true);
    if (decoded.ok) {
      assert.equal(decoded.params.length, 2);
      assert.equal(decoded.params[1].value, '1000000000000000000');
    }
  }
});

