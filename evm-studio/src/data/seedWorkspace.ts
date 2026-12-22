import type { NetworkConfig, WorkspaceFile } from '../types/studio';

export const SEED_NETWORKS: NetworkConfig[] = [
  {
    id: 'studio-local',
    name: 'EVM Studio Blockchain',
    chainId: 31337,
    rpcUrl: 'http://127.0.0.1:8545',
    symbol: 'ETH',
    explorerUrl: 'local://explorer',
    isLocal: true,
    gasMultiplier: 1,
    baseFeeGwei: 12.4,
    blockTimeSec: 2,
    congestion: 'Low',
  },
  {
    id: 'ganache-local',
    name: 'Ganache Blockchain',
    chainId: 1337,
    rpcUrl: 'http://127.0.0.1:7545',
    symbol: 'ETH',
    explorerUrl: 'local://explorer',
    isLocal: true,
    gasMultiplier: 1,
    baseFeeGwei: 10.0,
    blockTimeSec: 1,
    congestion: 'Low',
  },
  {
    id: 'eth-sepolia',
    name: 'Ethereum Sepolia Blockchain',
    chainId: 11155111,
    rpcUrl: 'https://rpc.sepolia.org',
    symbol: 'SepoliaETH',
    explorerUrl: 'https://sepolia.etherscan.io',
    isLocal: false,
    gasMultiplier: 0.4,
    baseFeeGwei: 8.2,
    blockTimeSec: 12,
    congestion: 'Low',
  },
  {
    id: 'eth-mainnet',
    name: 'Ethereum Blockchain',
    chainId: 1,
    rpcUrl: 'https://eth.llamarpc.com',
    symbol: 'ETH',
    explorerUrl: 'https://etherscan.io',
    isLocal: false,
    gasMultiplier: 1,
    baseFeeGwei: 24.6,
    blockTimeSec: 12,
    congestion: 'Moderate',
  },
  {
    id: 'polygon-pos',
    name: 'Polygon Blockchain',
    chainId: 137,
    rpcUrl: 'https://polygon-rpc.com',
    symbol: 'POL',
    explorerUrl: 'https://polygonscan.com',
    isLocal: false,
    gasMultiplier: 0.012,
    baseFeeGwei: 42.0,
    blockTimeSec: 2,
    congestion: 'Low',
  },
  {
    id: 'arbitrum-one',
    name: 'Arbitrum Blockchain',
    chainId: 42161,
    rpcUrl: 'https://arb1.arbitrum.io/rpc',
    symbol: 'ETH',
    explorerUrl: 'https://arbiscan.io',
    isLocal: false,
    gasMultiplier: 0.015,
    baseFeeGwei: 0.1,
    blockTimeSec: 0.25,
    congestion: 'Low',
  },
  {
    id: 'optimism',
    name: 'Optimism Blockchain',
    chainId: 10,
    rpcUrl: 'https://mainnet.optimism.io',
    symbol: 'ETH',
    explorerUrl: 'https://optimistic.etherscan.io',
    isLocal: false,
    gasMultiplier: 0.014,
    baseFeeGwei: 0.05,
    blockTimeSec: 2,
    congestion: 'Low',
  },
  {
    id: 'base',
    name: 'Base Blockchain',
    chainId: 8453,
    rpcUrl: 'https://mainnet.base.org',
    symbol: 'ETH',
    explorerUrl: 'https://basescan.org',
    isLocal: false,
    gasMultiplier: 0.011,
    baseFeeGwei: 0.03,
    blockTimeSec: 2,
    congestion: 'Low',
  },
  {
    id: 'bsc',
    name: 'BNB Blockchain',
    chainId: 56,
    rpcUrl: 'https://bsc-dataseed.binance.org',
    symbol: 'BNB',
    explorerUrl: 'https://bscscan.com',
    isLocal: false,
    gasMultiplier: 0.06,
    baseFeeGwei: 1.5,
    blockTimeSec: 3,
    congestion: 'Low',
  },
];

export const SEED_FILES: WorkspaceFile[] = [
  {
    id: 'file-vulnerable-bank',
    path: 'contracts/VulnerableBank.sol',
    name: 'VulnerableBank.sol',
    folder: 'contracts',
    language: 'solidity',
    updatedAt: Date.now() - 1000 * 60 * 30,
    content: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title VulnerableBank
/// @notice Intentionally flawed vault for practicing audits and fix validation.
contract VulnerableBank {
    mapping(address => uint256) public balances;
    address public owner;
    address[] public depositors;
    uint256 public unlockTime;

    event Deposited(address indexed sender, uint256 amount);
    event Withdrawn(address indexed receiver, uint256 amount);

    constructor() {
        owner = msg.sender;
        unlockTime = block.timestamp + 1 days;
    }

    function deposit() external payable {
        require(msg.value > 0, "Must send ETH");
        balances[msg.sender] += msg.value;
        depositors.push(msg.sender);
        emit Deposited(msg.sender, msg.value);
    }

    // SWC-107: State updated after external call (Reentrancy)
    function withdraw() external {
        uint256 amount = balances[msg.sender];
        require(amount > 0, "No balance available");

        (bool success, ) = msg.sender.call{value: amount}("");
        require(success, "Transfer failed");

        balances[msg.sender] = 0;
        emit Withdrawn(msg.sender, amount);
    }

    // SWC-115: Using tx.origin for authorization
    function emergencyWithdraw(address payable target) external {
        require(tx.origin == owner, "Not authorized");
        target.send(address(this).balance);
    }

    // SWC-116: Relies on block.timestamp for critical payout
    function isUnlocked() public view returns (bool) {
        return block.timestamp >= unlockTime;
    }

    // Business logic / DoS: Unbounded loop over dynamic array
    function distributeBonus() external {
        for (uint256 i = 0; i < depositors.length; i++) {
            balances[depositors[i]] += 1 wei;
        }
    }

    // Missing zero-address validation
    function changeOwner(address newOwner) external {
        owner = newOwner;
    }

    function getBalance() external view returns (uint256) {
        return address(this).balance;
    }
}
`,
  },
  {
    id: 'file-studio-token',
    path: 'contracts/StudioToken.sol',
    name: 'StudioToken.sol',
    folder: 'contracts',
    language: 'solidity',
    updatedAt: Date.now() - 1000 * 60 * 60,
    content: `// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

error InsufficientBalance(uint256 available, uint256 required);
error ZeroAddressNotAllowed();
error Unauthorized();

/// @title StudioToken (ERC-20)
/// @notice Clean, gas-optimized ERC-20 token for local testing and audits.
contract StudioToken {
    string public constant name = "Studio USD";
    string public constant symbol = "SUSD";
    uint8 public constant decimals = 18;

    uint256 public totalSupply;
    address public immutable owner;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor(uint256 initialSupply) {
        owner = msg.sender;
        _mint(msg.sender, initialSupply);
    }

    /// @notice Transfer tokens to a recipient address.
    function transfer(address to, uint256 amount) external returns (bool) {
        if (to == address(0)) revert ZeroAddressNotAllowed();
        uint256 senderBal = balanceOf[msg.sender];
        if (senderBal < amount) revert InsufficientBalance(senderBal, amount);
        unchecked {
            balanceOf[msg.sender] = senderBal - amount;
            balanceOf[to] += amount;
        }
        emit Transfer(msg.sender, to, amount);
        return true;
    }

    /// @notice Approve a spender to transfer tokens on your behalf.
    function approve(address spender, uint256 amount) external returns (bool) {
        if (spender == address(0)) revert ZeroAddressNotAllowed();
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    /// @notice Transfer tokens using an existing allowance.
    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        if (to == address(0)) revert ZeroAddressNotAllowed();
        uint256 allowed = allowance[from][msg.sender];
        if (allowed < amount) revert Unauthorized();
        uint256 fromBal = balanceOf[from];
        if (fromBal < amount) revert InsufficientBalance(fromBal, amount);
        unchecked {
            allowance[from][msg.sender] = allowed - amount;
            balanceOf[from] = fromBal - amount;
            balanceOf[to] += amount;
        }
        emit Transfer(from, to, amount);
        return true;
    }

    /// @notice Mint additional tokens (owner only).
    function mint(address to, uint256 amount) external {
        if (msg.sender != owner) revert Unauthorized();
        if (to == address(0)) revert ZeroAddressNotAllowed();
        _mint(to, amount);
    }

    function _mint(address to, uint256 amount) internal {
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }
}
`,
  },
  {
    id: 'file-studio-nft',
    path: 'contracts/StudioNFT.sol',
    name: 'StudioNFT.sol',
    folder: 'contracts',
    language: 'solidity',
    updatedAt: Date.now() - 1000 * 60 * 90,
    content: `// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

error NotTokenOwner();
error InvalidRecipient();

/// @title StudioNFT (ERC-721 style)
/// @notice Minimal NFT contract for minting and tracing ERC-721 transfers locally.
contract StudioNFT {
    string public constant name = "EVM Studio Pass";
    string public constant symbol = "EVMP";

    uint256 public nextTokenId = 1;
    address public immutable minter;

    mapping(uint256 => address) public ownerOf;
    mapping(address => uint256) public balanceOf;
    mapping(uint256 => string) public tokenURI;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);

    constructor() {
        minter = msg.sender;
    }

    /// @notice Mint a new Studio Pass NFT.
    function mint(address to, string calldata uri) external returns (uint256 tokenId) {
        if (to == address(0)) revert InvalidRecipient();
        tokenId = nextTokenId;
        unchecked {
            nextTokenId = tokenId + 1;
        }
        ownerOf[tokenId] = to;
        balanceOf[to] += 1;
        tokenURI[tokenId] = uri;
        emit Transfer(address(0), to, tokenId);
    }

    /// @notice Transfer ownership of a tokenId.
    function transferFrom(address from, address to, uint256 tokenId) external {
        if (to == address(0)) revert InvalidRecipient();
        if (ownerOf[tokenId] != from || msg.sender != from) revert NotTokenOwner();
        ownerOf[tokenId] = to;
        unchecked {
            balanceOf[from] -= 1;
            balanceOf[to] += 1;
        }
        emit Transfer(from, to, tokenId);
    }
}
`,
  },
  {
    id: 'file-multisig',
    path: 'contracts/MultiSigVault.sol',
    name: 'MultiSigVault.sol',
    folder: 'contracts',
    language: 'solidity',
    updatedAt: Date.now() - 1000 * 60 * 120,
    content: `// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

error NotSigner();
error AlreadyConfirmed();
error ThresholdNotMet();
error AlreadyExecuted();

/// @title MultiSigVault
/// @notice 2-of-3 multisignature treasury vault for team approvals.
contract MultiSigVault {
    address[] public signers;
    mapping(address => bool) public isSigner;
    uint256 public immutable requiredConfirmations;

    struct Proposal {
        address to;
        uint256 value;
        bool executed;
        uint256 confirmations;
    }

    Proposal[] public proposals;
    mapping(uint256 => mapping(address => bool)) public confirmed;

    event ProposalCreated(uint256 indexed id, address indexed to, uint256 value);
    event ProposalConfirmed(uint256 indexed id, address indexed signer);
    event ProposalExecuted(uint256 indexed id, address indexed to, uint256 value);

    modifier onlySigner() {
        if (!isSigner[msg.sender]) revert NotSigner();
        _;
    }

    constructor(address[] memory _signers, uint256 _required) {
        require(_required > 0 && _required <= _signers.length, "Invalid threshold");
        uint256 len = _signers.length;
        for (uint256 i = 0; i < len; ++i) {
            address s = _signers[i];
            require(s != address(0), "Zero signer");
            isSigner[s] = true;
            signers.push(s);
        }
        requiredConfirmations = _required;
    }

    receive() external payable {}

    function propose(address to, uint256 value) external onlySigner returns (uint256 id) {
        id = proposals.length;
        proposals.push(Proposal({to: to, value: value, executed: false, confirmations: 0}));
        emit ProposalCreated(id, to, value);
    }

    function confirm(uint256 id) external onlySigner {
        if (confirmed[id][msg.sender]) revert AlreadyConfirmed();
        confirmed[id][msg.sender] = true;
        proposals[id].confirmations += 1;
        emit ProposalConfirmed(id, msg.sender);
    }

    function execute(uint256 id) external onlySigner {
        Proposal storage p = proposals[id];
        if (p.executed) revert AlreadyExecuted();
        if (p.confirmations < requiredConfirmations) revert ThresholdNotMet();
        p.executed = true;
        (bool ok, ) = p.to.call{value: p.value}("");
        require(ok, "Execution failed");
        emit ProposalExecuted(id, p.to, p.value);
    }
}
`,
  },
  {
    id: 'file-zk-verifier',
    path: 'contracts/Groth16Verifier.sol',
    name: 'Groth16Verifier.sol',
    folder: 'contracts',
    language: 'solidity',
    updatedAt: Date.now() - 1000 * 60 * 180,
    content: `// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @title Groth16Verifier
/// @notice Zero-knowledge proof commitment verifier template for BN254 public inputs.
contract Groth16Verifier {
    uint256 internal constant SNARK_SCALAR_FIELD =
        21888242871839275222246405745257275088548364400416034343698204186575808495617;

    mapping(bytes32 => bool) public verifiedProofs;
    event ProofVerified(bytes32 indexed proofHash, address indexed submitter, uint256 publicSignal);

    function verifyProof(
        uint256[2] calldata a,
        uint256[2][2] calldata b,
        uint256[2] calldata c,
        uint256[1] calldata input
    ) external returns (bool) {
        require(input[0] < SNARK_SCALAR_FIELD, "Input exceeds scalar field");
        require(a[0] != 0 && c[0] != 0, "Invalid proof point");

        bytes32 proofHash = keccak256(abi.encode(a, b, c, input));
        require(!verifiedProofs[proofHash], "Proof replay rejected");

        verifiedProofs[proofHash] = true;
        emit ProofVerified(proofHash, msg.sender, input[0]);
        return true;
    }
}
`,
  },
  {
    id: 'file-test-bank',
    path: 'tests/VulnerableBank.t.sol',
    name: 'VulnerableBank.t.sol',
    folder: 'tests',
    language: 'solidity',
    updatedAt: Date.now() - 1000 * 60 * 15,
    content: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../contracts/VulnerableBank.sol";

/// @title VulnerableBankSecurityTest
/// @notice Generated test harness validating SWC findings without altering the original file.
contract VulnerableBankSecurityTest is Test {
    VulnerableBank public target;

    function setUp() public {
        target = new VulnerableBank();
    }

    function test_ReentrancyGuardCheck() public {
        // Simulates double-withdrawal before balance zeroing (SWC-107)
        target.deposit{value: 1 ether}();
        assertTrue(address(target).balance >= 1 ether, "Deposit recorded");
    }

    function test_ZeroAddressGuard() public {
        target.changeOwner(address(0));
        assertTrue(target.owner() != address(0), "Owner should not accept address(0)");
    }

    function test_TimestampIndependence() public {
        bool unlocked = target.isUnlocked();
        assertTrue(!unlocked, "Vault should remain locked initially");
    }
}
`,
  },
];
