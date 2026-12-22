import { ethers } from 'ethers';
import type {
  AbiItem,
  ChainBlock,
  ChainTransaction,
  CompiledContract,
  DeployedContract,
  EventLog,
  GasPoint,
  InternalTransaction,
  MultisigProposal,
  TestAccount,
  TokenTransfer,
} from '../types/studio';

export interface EvmChainState {
  chainId: number;
  accounts: TestAccount[];
  blocks: ChainBlock[];
  transactions: ChainTransaction[];
  contracts: DeployedContract[];
  multisigProposals: MultisigProposal[];
  gasHistory: GasPoint[];
  baseFeeGwei: number;
  blockGasLimit: number;
}

const STUDIO_MNEMONIC = 'test test test test test test test test test test test junk';

export function createTestAccounts(count = 6): TestAccount[] {
  const labels = [
    'Deployer (Owner)',
    'Treasury Signer #2',
    'Security Auditor #3',
    'User Alice',
    'User Bob',
    'Attacker Sandbox',
  ];
  const phrase = ethers.Mnemonic.fromPhrase(STUDIO_MNEMONIC);
  const accounts: TestAccount[] = [];
  for (let i = 0; i < count; i++) {
    const hd = ethers.HDNodeWallet.fromMnemonic(phrase, `m/44'/60'/0'/0/${i}`);
    accounts.push({
      index: i,
      label: labels[i] ?? `Account #${i}`,
      address: hd.address,
      privateKey: hd.privateKey,
      balanceEth: i === 5 ? '50.0000' : '100.0000',
      nonce: 0,
    });
  }
  return accounts;
}

export function computeContractAddress(sender: string, nonce: number): string {
  return ethers.getCreateAddress({ from: sender, nonce });
}

export function makeTxHash(seed: string): string {
  return ethers.keccak256(ethers.toUtf8Bytes(seed));
}

export function shortenHex(value: string, head = 6, tail = 4): string {
  if (!value || value.length <= head + tail + 2) return value;
  return `${value.slice(0, head + 2)}...${value.slice(-tail)}`;
}

function adjustBalance(balanceEth: string, deltaEth: number): string {
  const next = Math.max(0, Number(balanceEth) + deltaEth);
  return next.toFixed(4);
}

export function createInitialGasHistory(): GasPoint[] {
  const points: GasPoint[] = [];
  const base = [11.2, 12.1, 13.8, 15.4, 14.2, 12.7, 10.9, 9.8, 11.4, 12.6, 13.1, 12.4];
  const now = Date.now();
  for (let i = 0; i < base.length; i++) {
    const t = new Date(now - (base.length - 1 - i) * 60_000);
    const label = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    const bf = base[i];
    points.push({
      time: label,
      baseFee: bf,
      priorityFee: Number((1.1 + (i % 3) * 0.35).toFixed(2)),
      congestion: Math.min(95, Math.round(28 + bf * 2.4)),
    });
  }
  return points;
}

export function mineGenesisAndSeedChain(chainId = 31337): EvmChainState {
  const accounts = createTestAccounts(6);
  const now = Date.now();
  const genesisHash = makeTxHash(`genesis-${chainId}`);

  const genesisBlock: ChainBlock = {
    number: 0,
    hash: genesisHash,
    parentHash: ethers.ZeroHash,
    timestamp: now - 180_000,
    miner: accounts[0].address,
    gasUsed: 0,
    gasLimit: 30_000_000,
    baseFeeGwei: 10.0,
    txHashes: [],
    chainId,
  };

  let state: EvmChainState = {
    chainId,
    accounts,
    blocks: [genesisBlock],
    transactions: [],
    contracts: [],
    multisigProposals: [],
    gasHistory: createInitialGasHistory(),
    baseFeeGwei: 12.4,
    blockGasLimit: 30_000_000,
  };

  // Seed Block 1: StudioToken (ERC-20) deploy + mint
  const tokenAbi: AbiItem[] = [
    { type: 'constructor', inputs: [{ name: 'initialSupply', type: 'uint256' }] },
    { type: 'function', name: 'transfer', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ name: '', type: 'bool' }] },
    { type: 'function', name: 'mint', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [] },
    { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'account', type: 'address' }], outputs: [{ name: '', type: 'uint256' }] },
    { type: 'event', name: 'Transfer', inputs: [{ name: 'from', type: 'address', indexed: true }, { name: 'to', type: 'address', indexed: true }, { name: 'value', type: 'uint256' }] },
  ];

  const deployToken = deployContractOnChain(state, {
    fromIndex: 0,
    contractName: 'StudioToken',
    file: 'contracts/StudioToken.sol',
    abi: tokenAbi,
    bytecode: '608060405234801561001057600080fd5b50604051610a44380380610a44833960806040526004361061004a5760003560e01c8063a9059cbb1461004f57806370a082311461007d57806340c10f19146100b1575b600080fda2646970667358221220f3c812e9a4b7d6510c2e4f8a91b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d464736f6c63430009000033',
    deployedBytecode: '60806040526004361061004a5760003560e01c8063a9059cbb1461004f57806370a082311461007d57806340c10f19146100b1575b600080fda2646970667358221220f3c812e9a4b7d6510c2e4f8a91b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d464736f6c63430009000033',
    sourceCode: '// SPDX-License-Identifier: MIT\npragma solidity 0.8.24;\ncontract StudioToken { /* ERC-20 SUSD seeded on genesis */ }',
    methodIdentifiers: {
      'transfer(address,uint256)': 'a9059cbb',
      'balanceOf(address)': '70a08231',
      'mint(address,uint256)': '40c10f19',
    },
    constructorArgs: ['1000000'],
    valueEth: '0',
    gasLimit: 1_250_000,
    timestampOverride: now - 120_000,
  });
  state = deployToken.state;

  // Transfer 25,000 SUSD from Account #0 to Alice (#3)
  const tokenTransfer = executeContractCall(state, {
    fromIndex: 0,
    contractAddress: deployToken.contract.address,
    methodName: 'transfer',
    args: [state.accounts[3].address, '25000'],
    valueEth: '0',
    gasLimit: 120_000,
    timestampOverride: now - 90_000,
  });
  state = tokenTransfer.state;

  // Seed Block 3: StudioNFT deploy + mint NFT #1
  const nftAbi: AbiItem[] = [
    { type: 'constructor', inputs: [] },
    { type: 'function', name: 'mint', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'uri', type: 'string' }], outputs: [{ name: 'tokenId', type: 'uint256' }] },
    { type: 'function', name: 'transferFrom', stateMutability: 'nonpayable', inputs: [{ name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'tokenId', type: 'uint256' }], outputs: [] },
    { type: 'function', name: 'ownerOf', stateMutability: 'view', inputs: [{ name: 'tokenId', type: 'uint256' }], outputs: [{ name: '', type: 'address' }] },
    { type: 'event', name: 'Transfer', inputs: [{ name: 'from', type: 'address', indexed: true }, { name: 'to', type: 'address', indexed: true }, { name: 'tokenId', type: 'uint256', indexed: true }] },
  ];

  const deployNft = deployContractOnChain(state, {
    fromIndex: 0,
    contractName: 'StudioNFT',
    file: 'contracts/StudioNFT.sol',
    abi: nftAbi,
    bytecode: '608060405234801561001057600080fd5b506040516107cc3803806107cc83396080604052600436106100355760003560e01c80636352211e1461004057806323b872dd14610072575b600080fda2646970667358221220a1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff0064736f6c63430009000033',
    deployedBytecode: '6080604052600436106100355760003560e01c80636352211e1461004057806323b872dd14610072575b600080fda2646970667358221220a1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff0064736f6c63430009000033',
    sourceCode: '// SPDX-License-Identifier: MIT\npragma solidity 0.8.24;\ncontract StudioNFT { /* ERC-721 EVMP seeded on genesis */ }',
    methodIdentifiers: {
      'ownerOf(uint256)': '6352211e',
      'transferFrom(address,address,uint256)': '23b872dd',
    },
    constructorArgs: [],
    valueEth: '0',
    gasLimit: 980_000,
    timestampOverride: now - 60_000,
  });
  state = deployNft.state;

  const mintNft = executeContractCall(state, {
    fromIndex: 0,
    contractAddress: deployNft.contract.address,
    methodName: 'mint',
    args: [state.accounts[3].address, 'ipfs://evm-studio/pass-1.json'],
    valueEth: '0',
    gasLimit: 165_000,
    timestampOverride: now - 35_000,
  });
  state = mintNft.state;

  // Seed a MultiSig proposal for immediate interaction
  state.multisigProposals = [
    {
      id: 1,
      to: state.accounts[3].address,
      valueEth: '2.5',
      description: 'Grant payout to smart contract security reviewer',
      dataHex: '0x',
      proposer: state.accounts[0].address,
      confirmations: [state.accounts[0].address],
      requiredConfirmations: 2,
      executed: false,
      createdAt: now - 25_000,
    },
  ];

  return state;
}

export function deployContractOnChain(
  prevState: EvmChainState,
  params: {
    fromIndex: number;
    compiled?: CompiledContract;
    contractName?: string;
    file?: string;
    abi?: AbiItem[];
    bytecode?: string;
    deployedBytecode?: string;
    sourceCode?: string;
    compilerVersion?: string;
    evmVersion?: string;
    optimizerEnabled?: boolean;
    optimizerRuns?: number;
    methodIdentifiers?: Record<string, string>;
    constructorArgs?: string[];
    valueEth?: string;
    gasLimit?: number;
    timestampOverride?: number;
  },
): { state: EvmChainState; contract: DeployedContract; tx: ChainTransaction; block: ChainBlock } {
  const fromAcc = prevState.accounts[params.fromIndex] ?? prevState.accounts[0];
  const contractName = params.compiled?.name ?? params.contractName ?? 'Contract';
  const file = params.compiled?.file ?? params.file ?? 'contracts/Contract.sol';
  const abi = params.compiled?.abi ?? params.abi ?? [];
  const bytecode = params.compiled?.bytecode ?? params.bytecode ?? '6080604052';
  const deployedBytecode = params.compiled?.deployedBytecode ?? params.deployedBytecode ?? bytecode;
  const opcodes = params.compiled?.opcodes ?? '';
  const deployedOpcodes = params.compiled?.deployedOpcodes ?? opcodes;
  const sourceCode = params.sourceCode ?? '';
  const methodIdentifiers = params.compiled?.methodIdentifiers ?? params.methodIdentifiers ?? {};
  const args = params.constructorArgs ?? [];
  const valueEthNum = Number(params.valueEth ?? '0') || 0;
  const timestamp = params.timestampOverride ?? Date.now();

  const nextBlockNum = (prevState.blocks[prevState.blocks.length - 1]?.number ?? 0) + 1;
  const parentHash = prevState.blocks[prevState.blocks.length - 1]?.hash ?? ethers.ZeroHash;
  const contractAddress = computeContractAddress(fromAcc.address, fromAcc.nonce);
  const txHash = makeTxHash(`deploy-${contractName}-${fromAcc.address}-${fromAcc.nonce}-${timestamp}`);
  const gasUsed = Math.min(
    params.gasLimit ?? 3_000_000,
    Math.max(210_000, Math.round(bytecode.length * 140 + 185_000)),
  );
  const ethFee = (gasUsed * prevState.baseFeeGwei) / 1e9;

  const isErc20 = /Token|ERC20/i.test(contractName) || abi.some((i) => i.name === 'balanceOf' && i.inputs?.length === 1 && i.inputs[0].type === 'address');
  const isErc721 = /NFT|ERC721|Pass/i.test(contractName) || abi.some((i) => i.name === 'ownerOf');

  const logs: EventLog[] = [];
  const tokenTransfers: TokenTransfer[] = [];
  const balances: Record<string, string> = {};
  const owners: Record<string, string> = {};
  let initialSupply = '0';

  if (isErc20 && !isErc721) {
    initialSupply = args[0] && !Number.isNaN(Number(args[0])) ? String(args[0]) : '1000000';
    balances[fromAcc.address] = initialSupply;
    logs.push({
      id: `log-${txHash.slice(2, 10)}-0`,
      txHash,
      blockNumber: nextBlockNum,
      timestamp,
      logIndex: 0,
      address: contractAddress,
      contractName,
      eventName: 'Transfer',
      signature: 'Transfer(address,address,uint256)',
      topics: [
        ethers.id('Transfer(address,address,uint256)'),
        ethers.zeroPadValue(ethers.ZeroAddress, 32),
        ethers.zeroPadValue(fromAcc.address, 32),
      ],
      data: { from: ethers.ZeroAddress, to: fromAcc.address, value: initialSupply },
    });
    tokenTransfers.push({
      id: `tt-${txHash.slice(2, 10)}-0`,
      txHash,
      blockNumber: nextBlockNum,
      timestamp,
      standard: 'ERC20',
      contractAddress,
      tokenName: contractName,
      tokenSymbol: contractName === 'StudioToken' ? 'SUSD' : contractName.slice(0, 4).toUpperCase(),
      from: ethers.ZeroAddress,
      to: fromAcc.address,
      amountOrTokenId: initialSupply,
      decimals: 18,
    });
  } else {
    logs.push({
      id: `log-${txHash.slice(2, 10)}-0`,
      txHash,
      blockNumber: nextBlockNum,
      timestamp,
      logIndex: 0,
      address: contractAddress,
      contractName,
      eventName: 'ContractDeployed',
      signature: 'ContractDeployed(address,address)',
      topics: [
        ethers.id('ContractDeployed(address,address)'),
        ethers.zeroPadValue(contractAddress, 32),
        ethers.zeroPadValue(fromAcc.address, 32),
      ],
      data: { contract: contractAddress, deployer: fromAcc.address },
    });
  }

  const internalTxs: InternalTransaction[] = [
    {
      id: `itx-${txHash.slice(2, 10)}-0`,
      parentTxHash: txHash,
      blockNumber: nextBlockNum,
      timestamp,
      type: 'CREATE',
      from: fromAcc.address,
      to: contractAddress,
      valueEth: valueEthNum.toFixed(4),
      gasLimit: params.gasLimit ?? 3_000_000,
      gasUsed,
      depth: 0,
      success: true,
      note: `Created ${contractName} (${Math.floor(bytecode.length / 2)} bytes)`,
    },
  ];

  const cleanRuntime = deployedBytecode.startsWith('0x') ? deployedBytecode : `0x${deployedBytecode || '00'}`;
  const codeHash = ethers.keccak256(cleanRuntime);

  const contract: DeployedContract = {
    address: contractAddress,
    name: contractName,
    file,
    abi,
    creator: fromAcc.address,
    deployTxHash: txHash,
    blockNumber: nextBlockNum,
    chainId: prevState.chainId,
    networkName: prevState.chainId === 1337 ? 'Ganache Local' : 'EVM Studio Local',
    timestamp,
    balanceEth: valueEthNum.toFixed(4),
    constructorArgs: args,
    verified: true,
    bytecode,
    deployedBytecode,
    opcodes,
    deployedOpcodes,
    sourceCode,
    compilerVersion: params.compilerVersion ?? '0.9.0',
    evmVersion: params.evmVersion ?? 'shanghai',
    optimizerEnabled: params.optimizerEnabled ?? true,
    optimizerRuns: params.optimizerRuns ?? 200,
    methodIdentifiers,
    storageLayout: params.compiled?.storageLayout ?? null,
    codeHash,
    state: { owner: fromAcc.address, unlockTime: String(Math.floor(timestamp / 1000) + 86400) },
    balances,
    owners,
    nextTokenId: 1,
    tokenMeta: isErc721
      ? { name: contractName === 'StudioNFT' ? 'EVM Studio Pass' : contractName, symbol: contractName === 'StudioNFT' ? 'EVMP' : 'NFT', decimals: 0, totalSupply: '0', kind: 'ERC721' }
      : isErc20
        ? { name: contractName === 'StudioToken' ? 'Studio USD' : contractName, symbol: contractName === 'StudioToken' ? 'SUSD' : contractName.slice(0, 4).toUpperCase(), decimals: 18, totalSupply: initialSupply, kind: 'ERC20' }
        : { name: contractName, symbol: '', decimals: 0, totalSupply: '0', kind: 'CONTRACT' },
  };

  const tx: ChainTransaction = {
    hash: txHash,
    blockNumber: nextBlockNum,
    timestamp,
    from: fromAcc.address,
    to: null,
    contractAddress,
    contractName,
    method: 'constructor',
    valueEth: valueEthNum.toFixed(4),
    gasPriceGwei: prevState.baseFeeGwei,
    gasLimit: params.gasLimit ?? 3_000_000,
    gasUsed,
    nonce: fromAcc.nonce,
    status: 'success',
    inputHex: `0x${bytecode.slice(0, 96)}${bytecode.length > 96 ? '...' : ''}`,
    decodedInput: `constructor(${args.join(', ')})`,
    signature: `constructor(${args.map(() => 'arg').join(',')})`,
    txType: 'deploy',
    chainId: prevState.chainId,
    logs,
    internalTxs,
    tokenTransfers,
  };

  const block: ChainBlock = {
    number: nextBlockNum,
    hash: makeTxHash(`block-${nextBlockNum}-${parentHash}-${txHash}`),
    parentHash,
    timestamp,
    miner: prevState.accounts[0].address,
    gasUsed,
    gasLimit: prevState.blockGasLimit,
    baseFeeGwei: prevState.baseFeeGwei,
    txHashes: [txHash],
    chainId: prevState.chainId,
  };

  const nextAccounts = prevState.accounts.map((acc) =>
    acc.index === fromAcc.index
      ? { ...acc, nonce: acc.nonce + 1, balanceEth: adjustBalance(acc.balanceEth, -(valueEthNum + ethFee)) }
      : acc,
  );

  return {
    state: {
      ...prevState,
      accounts: nextAccounts,
      blocks: [...prevState.blocks, block],
      transactions: [tx, ...prevState.transactions],
      contracts: [contract, ...prevState.contracts],
    },
    contract,
    tx,
    block,
  };
}

export function executeContractCall(
  prevState: EvmChainState,
  params: {
    fromIndex: number;
    contractAddress: string;
    methodName: string;
    args: string[];
    valueEth: string;
    gasLimit?: number;
    timestampOverride?: number;
  },
): { state: EvmChainState; tx: ChainTransaction; output: string } {
  const fromAcc = prevState.accounts[params.fromIndex] ?? prevState.accounts[0];
  const targetIdx = prevState.contracts.findIndex(
    (c) => c.address.toLowerCase() === params.contractAddress.toLowerCase(),
  );
  if (targetIdx === -1) {
    throw new Error(`Contract not found at ${params.contractAddress}`);
  }
  const target = { ...prevState.contracts[targetIdx], balances: { ...prevState.contracts[targetIdx].balances }, owners: { ...(prevState.contracts[targetIdx].owners ?? {}) }, state: { ...prevState.contracts[targetIdx].state } };
  const valueEthNum = Number(params.valueEth || '0') || 0;
  const timestamp = params.timestampOverride ?? Date.now();
  const nextBlockNum = (prevState.blocks[prevState.blocks.length - 1]?.number ?? 0) + 1;
  const parentHash = prevState.blocks[prevState.blocks.length - 1]?.hash ?? ethers.ZeroHash;
  const txHash = makeTxHash(`call-${params.methodName}-${fromAcc.address}-${fromAcc.nonce}-${timestamp}`);
  const gasUsed = Math.min(params.gasLimit ?? 300_000, 48_000 + Math.floor((params.args.join('').length + params.methodName.length) * 620));
  const ethFee = (gasUsed * prevState.baseFeeGwei) / 1e9;

  const logs: EventLog[] = [];
  const internalTxs: InternalTransaction[] = [];
  const tokenTransfers: TokenTransfer[] = [];
  let txType: ChainTransaction['txType'] = 'call';
  let status: ChainTransaction['status'] = 'success';
  let errorReason: string | undefined;
  let output = 'Transaction confirmed';
  let nextAccounts = [...prevState.accounts];
  let accountDelta = -(valueEthNum + ethFee);

  const method = params.methodName;

  if (method === 'deposit') {
    if (valueEthNum <= 0) {
      status = 'reverted';
      errorReason = 'Must send ETH';
      output = 'Revert: Must send ETH';
    } else {
      const prev = Number(target.balances[fromAcc.address] ?? '0');
      target.balances[fromAcc.address] = (prev + valueEthNum).toFixed(4);
      target.balanceEth = (Number(target.balanceEth) + valueEthNum).toFixed(4);
      output = `Deposited ${valueEthNum.toFixed(4)} ETH`;
      logs.push({
        id: `log-${txHash.slice(2, 10)}-0`,
        txHash,
        blockNumber: nextBlockNum,
        timestamp,
        logIndex: 0,
        address: target.address,
        contractName: target.name,
        eventName: 'Deposited',
        signature: 'Deposited(address,uint256)',
        topics: [ethers.id('Deposited(address,uint256)'), ethers.zeroPadValue(fromAcc.address, 32)],
        data: { sender: fromAcc.address, amount: `${valueEthNum} ETH` },
      });
    }
  } else if (method === 'withdraw') {
    const deposited = Number(target.balances[fromAcc.address] ?? '0');
    if (deposited <= 0) {
      status = 'reverted';
      errorReason = 'No balance available';
      output = 'Revert: No balance available';
    } else {
      target.balances[fromAcc.address] = '0';
      target.balanceEth = Math.max(0, Number(target.balanceEth) - deposited).toFixed(4);
      accountDelta += deposited;
      output = `Withdrew ${deposited.toFixed(4)} ETH`;
      internalTxs.push({
        id: `itx-${txHash.slice(2, 10)}-1`,
        parentTxHash: txHash,
        blockNumber: nextBlockNum,
        timestamp,
        type: 'CALL',
        from: target.address,
        to: fromAcc.address,
        valueEth: deposited.toFixed(4),
        gasLimit: 90_000,
        gasUsed: 21_400,
        depth: 1,
        success: true,
        note: 'Internal ETH payout via .call{value}',
      });
      logs.push({
        id: `log-${txHash.slice(2, 10)}-0`,
        txHash,
        blockNumber: nextBlockNum,
        timestamp,
        logIndex: 0,
        address: target.address,
        contractName: target.name,
        eventName: 'Withdrawn',
        signature: 'Withdrawn(address,uint256)',
        topics: [ethers.id('Withdrawn(address,uint256)'), ethers.zeroPadValue(fromAcc.address, 32)],
        data: { receiver: fromAcc.address, amount: `${deposited} ETH` },
      });
    }
  } else if (method === 'transfer' && target.tokenMeta?.kind === 'ERC20') {
    txType = 'erc20';
    const to = params.args[0] ?? prevState.accounts[1].address;
    const amt = Math.max(0, Number(params.args[1] ?? '0'));
    const fromBal = Number(target.balances[fromAcc.address] ?? '0');
    if (fromBal < amt) {
      status = 'reverted';
      errorReason = 'InsufficientBalance';
      output = `Revert: InsufficientBalance(${fromBal}, ${amt})`;
    } else {
      target.balances[fromAcc.address] = String(fromBal - amt);
      target.balances[to] = String(Number(target.balances[to] ?? '0') + amt);
      output = `Transferred ${amt} ${target.tokenMeta.symbol} to ${shortenHex(to)}`;
      tokenTransfers.push({
        id: `tt-${txHash.slice(2, 10)}-0`,
        txHash,
        blockNumber: nextBlockNum,
        timestamp,
        standard: 'ERC20',
        contractAddress: target.address,
        tokenName: target.tokenMeta.name,
        tokenSymbol: target.tokenMeta.symbol,
        from: fromAcc.address,
        to,
        amountOrTokenId: String(amt),
        decimals: 18,
      });
      logs.push({
        id: `log-${txHash.slice(2, 10)}-0`,
        txHash,
        blockNumber: nextBlockNum,
        timestamp,
        logIndex: 0,
        address: target.address,
        contractName: target.name,
        eventName: 'Transfer',
        signature: 'Transfer(address,address,uint256)',
        topics: [ethers.id('Transfer(address,address,uint256)'), ethers.zeroPadValue(fromAcc.address, 32), ethers.zeroPadValue(to, 32)],
        data: { from: fromAcc.address, to, value: String(amt) },
      });
    }
  } else if (method === 'mint' && target.tokenMeta?.kind === 'ERC721') {
    txType = 'nft';
    const to = params.args[0] ?? fromAcc.address;
    const tokenId = target.nextTokenId ?? 1;
    target.nextTokenId = tokenId + 1;
    target.owners[String(tokenId)] = to;
    target.balances[to] = String(Number(target.balances[to] ?? '0') + 1);
    target.tokenMeta = { ...target.tokenMeta, totalSupply: String(tokenId) };
    output = `Minted ${target.tokenMeta.symbol} #${tokenId} to ${shortenHex(to)}`;
    tokenTransfers.push({
      id: `tt-${txHash.slice(2, 10)}-0`,
      txHash,
      blockNumber: nextBlockNum,
      timestamp,
      standard: 'ERC721',
      contractAddress: target.address,
      tokenName: target.tokenMeta.name,
      tokenSymbol: target.tokenMeta.symbol,
      from: ethers.ZeroAddress,
      to,
      amountOrTokenId: String(tokenId),
    });
    logs.push({
      id: `log-${txHash.slice(2, 10)}-0`,
      txHash,
      blockNumber: nextBlockNum,
      timestamp,
      logIndex: 0,
      address: target.address,
      contractName: target.name,
      eventName: 'Transfer',
      signature: 'Transfer(address,address,uint256)',
      topics: [ethers.id('Transfer(address,address,uint256)'), ethers.zeroPadValue(ethers.ZeroAddress, 32), ethers.zeroPadValue(to, 32)],
      data: { from: ethers.ZeroAddress, to, tokenId: String(tokenId) },
    });
  } else if (method === 'changeOwner' && params.args[0]) {
    target.state.owner = params.args[0];
    output = `Owner updated to ${shortenHex(params.args[0])}`;
    logs.push({
      id: `log-${txHash.slice(2, 10)}-0`,
      txHash,
      blockNumber: nextBlockNum,
      timestamp,
      logIndex: 0,
      address: target.address,
      contractName: target.name,
      eventName: 'OwnershipUpdated',
      signature: 'OwnershipUpdated(address)',
      topics: [ethers.id('OwnershipUpdated(address)')],
      data: { newOwner: params.args[0] },
    });
  } else {
    target.balanceEth = (Number(target.balanceEth) + valueEthNum).toFixed(4);
    logs.push({
      id: `log-${txHash.slice(2, 10)}-0`,
      txHash,
      blockNumber: nextBlockNum,
      timestamp,
      logIndex: 0,
      address: target.address,
      contractName: target.name,
      eventName: `${method}Executed`,
      signature: `${method}Executed(address)`,
      topics: [ethers.id(`${method}Executed(address)`)],
      data: { caller: fromAcc.address, args: params.args.join(', ') || 'none' },
    });
    output = `${method}(${params.args.join(', ')}) succeeded`;
  }

  internalTxs.unshift({
    id: `itx-${txHash.slice(2, 10)}-0`,
    parentTxHash: txHash,
    blockNumber: nextBlockNum,
    timestamp,
    type: 'CALL',
    from: fromAcc.address,
    to: target.address,
    valueEth: valueEthNum.toFixed(4),
    gasLimit: params.gasLimit ?? 300_000,
    gasUsed,
    depth: 0,
    success: status === 'success',
    note: `Top-level call to ${target.name}.${method}()`,
  });

  const selector = ethers.id(`${method}(${params.args.map(() => 'string').join(',')})`).slice(0, 10);
  const tx: ChainTransaction = {
    hash: txHash,
    blockNumber: nextBlockNum,
    timestamp,
    from: fromAcc.address,
    to: target.address,
    contractName: target.name,
    method,
    valueEth: valueEthNum.toFixed(4),
    gasPriceGwei: prevState.baseFeeGwei,
    gasLimit: params.gasLimit ?? 300_000,
    gasUsed,
    nonce: fromAcc.nonce,
    status,
    errorReason,
    inputHex: `${selector}${ethers.keccak256(ethers.toUtf8Bytes(params.args.join('|'))).slice(2, 42)}`,
    decodedInput: `${method}(${params.args.join(', ')})`,
    signature: `${method}(${params.args.length} args)`,
    txType,
    chainId: prevState.chainId,
    logs,
    internalTxs,
    tokenTransfers,
  };

  const block: ChainBlock = {
    number: nextBlockNum,
    hash: makeTxHash(`block-${nextBlockNum}-${parentHash}-${txHash}`),
    parentHash,
    timestamp,
    miner: prevState.accounts[0].address,
    gasUsed,
    gasLimit: prevState.blockGasLimit,
    baseFeeGwei: prevState.baseFeeGwei,
    txHashes: [txHash],
    chainId: prevState.chainId,
  };

  nextAccounts = nextAccounts.map((acc) =>
    acc.index === fromAcc.index
      ? { ...acc, nonce: acc.nonce + 1, balanceEth: adjustBalance(acc.balanceEth, accountDelta) }
      : acc,
  );

  const nextContracts = [...prevState.contracts];
  nextContracts[targetIdx] = target;

  return {
    state: {
      ...prevState,
      accounts: nextAccounts,
      blocks: [...prevState.blocks, block],
      transactions: [tx, ...prevState.transactions],
      contracts: nextContracts,
    },
    tx,
    output,
  };
}

export function sendNativeTransfer(
  prevState: EvmChainState,
  fromIndex: number,
  toAddress: string,
  valueEth: string,
): { state: EvmChainState; tx: ChainTransaction } {
  const fromAcc = prevState.accounts[fromIndex] ?? prevState.accounts[0];
  const amount = Math.max(0, Number(valueEth) || 0);
  const timestamp = Date.now();
  const nextBlockNum = (prevState.blocks[prevState.blocks.length - 1]?.number ?? 0) + 1;
  const parentHash = prevState.blocks[prevState.blocks.length - 1]?.hash ?? ethers.ZeroHash;
  const txHash = makeTxHash(`transfer-${fromAcc.address}-${toAddress}-${amount}-${fromAcc.nonce}-${timestamp}`);
  const gasUsed = 21_000;
  const feeEth = (gasUsed * prevState.baseFeeGwei) / 1e9;

  const tx: ChainTransaction = {
    hash: txHash,
    blockNumber: nextBlockNum,
    timestamp,
    from: fromAcc.address,
    to: toAddress,
    method: 'transfer',
    valueEth: amount.toFixed(4),
    gasPriceGwei: prevState.baseFeeGwei,
    gasLimit: 21_000,
    gasUsed,
    nonce: fromAcc.nonce,
    status: 'success',
    inputHex: '0x',
    decodedInput: `Native ETH Transfer (${amount} ETH)`,
    signature: 'transfer()',
    txType: 'transfer',
    chainId: prevState.chainId,
    logs: [],
    internalTxs: [],
    tokenTransfers: [],
  };

  const block: ChainBlock = {
    number: nextBlockNum,
    hash: makeTxHash(`block-${nextBlockNum}-${parentHash}-${txHash}`),
    parentHash,
    timestamp,
    miner: prevState.accounts[0].address,
    gasUsed,
    gasLimit: prevState.blockGasLimit,
    baseFeeGwei: prevState.baseFeeGwei,
    txHashes: [txHash],
    chainId: prevState.chainId,
  };

  const nextAccounts = prevState.accounts.map((acc) => {
    if (acc.index === fromAcc.index) {
      return { ...acc, nonce: acc.nonce + 1, balanceEth: adjustBalance(acc.balanceEth, -(amount + feeEth)) };
    }
    if (acc.address.toLowerCase() === toAddress.toLowerCase()) {
      return { ...acc, balanceEth: adjustBalance(acc.balanceEth, amount) };
    }
    return acc;
  });

  return {
    state: {
      ...prevState,
      accounts: nextAccounts,
      blocks: [...prevState.blocks, block],
      transactions: [tx, ...prevState.transactions],
    },
    tx,
  };
}

export function mineEmptyBlock(prevState: EvmChainState): EvmChainState {
  const timestamp = Date.now();
  const nextBlockNum = (prevState.blocks[prevState.blocks.length - 1]?.number ?? 0) + 1;
  const parentHash = prevState.blocks[prevState.blocks.length - 1]?.hash ?? ethers.ZeroHash;
  const block: ChainBlock = {
    number: nextBlockNum,
    hash: makeTxHash(`empty-block-${nextBlockNum}-${timestamp}`),
    parentHash,
    timestamp,
    miner: prevState.accounts[0].address,
    gasUsed: 0,
    gasLimit: prevState.blockGasLimit,
    baseFeeGwei: Number((Math.max(4, prevState.baseFeeGwei + (Math.random() - 0.5) * 1.4)).toFixed(2)),
    txHashes: [],
    chainId: prevState.chainId,
  };
  return {
    ...prevState,
    blocks: [...prevState.blocks, block],
    baseFeeGwei: block.baseFeeGwei,
  };
}

export function createMultisigProposal(
  prevState: EvmChainState,
  proposerIndex: number,
  to: string,
  valueEth: string,
  description: string,
): EvmChainState {
  const proposer = prevState.accounts[proposerIndex] ?? prevState.accounts[0];
  const nextId = (prevState.multisigProposals[0]?.id ?? 0) + 1;
  const proposal: MultisigProposal = {
    id: nextId,
    to,
    valueEth,
    description,
    dataHex: '0x',
    proposer: proposer.address,
    confirmations: [proposer.address],
    requiredConfirmations: 2,
    executed: false,
    createdAt: Date.now(),
  };
  return {
    ...prevState,
    multisigProposals: [proposal, ...prevState.multisigProposals],
  };
}

export function confirmAndMaybeExecuteMultisig(
  prevState: EvmChainState,
  proposalId: number,
  signerIndex: number,
  executeNow = false,
): EvmChainState {
  const signer = prevState.accounts[signerIndex] ?? prevState.accounts[0];
  let state = { ...prevState };
  const proposals = prevState.multisigProposals.map((p) => {
    if (p.id !== proposalId || p.executed) return p;
    const confirmations = p.confirmations.includes(signer.address)
      ? p.confirmations
      : [...p.confirmations, signer.address];
    return { ...p, confirmations };
  });
  state = { ...state, multisigProposals: proposals };

  const target = proposals.find((p) => p.id === proposalId);
  if (executeNow && target && !target.executed && target.confirmations.length >= target.requiredConfirmations) {
    const res = sendNativeTransfer(state, 0, target.to, target.valueEth);
    res.tx.txType = 'multisig';
    res.tx.method = `execProposal(#${target.id})`;
    res.tx.decodedInput = `MultiSig execute proposal #${target.id} -> ${target.valueEth} ETH to ${shortenHex(target.to)}`;
    state = {
      ...res.state,
      multisigProposals: res.state.multisigProposals.map((p) =>
        p.id === proposalId ? { ...p, executed: true, txHash: res.tx.hash } : p,
      ),
    };
  }
  return state;
}

export async function signMessageWithAccount(account: TestAccount, message: string): Promise<string> {
  const wallet = new ethers.Wallet(account.privateKey);
  return wallet.signMessage(message);
}
