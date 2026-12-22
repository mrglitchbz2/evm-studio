# EVM Studio

**EVM Studio** is a professional, offline-ready Solidity IDE, local EVM blockchain explorer, zero-API-key smart contract security auditor, code doctor, bytecode analyzer, ZK utility workbench, and desktop-ready development suite.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Solidity](https://img.shields.io/badge/Solidity-0.4.0--0.9.0_(106_releases)-363636?logo=solidity&logoColor=white)
![OpenZeppelin](https://img.shields.io/badge/OpenZeppelin-v5.6.1_(312_contracts)-4E5EE4)

---

## Features

### 1. Professional Solidity IDE
- **Monaco Code Editor** with Solidity syntax highlighting, smart suggestions, inline error/warning markers, multi-file tabs, and **Light / Dark themes** (Dark default).
- **Workspace File & Folder Management** (`contracts/` and `tests/`), file upload/creation, and persistent browser storage.
- **Command Palette (`Ctrl+K`)** for fast keyboard navigation across files, compiler actions, tools, and the OpenZeppelin Library.
- **Expandable Live Terminal & Activity Console** with command history (Up/Down arrows) and real-time compile, audit, and blockchain logs.

### 2. Offline Solidity Compiler & OpenZeppelin Library
- **106 official Solidity release profiles** (`0.4.0` through `0.9.0`, including `0.8.31–0.8.39`) with branch filters, search, optimizer runs, and Via-IR toggle.
- Runs offline via `solc 0.9.0` with automatic compatibility pragma normalization and EVM target configuration.
- **All 312 official OpenZeppelin v5.6.1 contracts bundled offline**:
  - **226 standard contracts** (`@openzeppelin/contracts`)
  - **86 upgradeable contracts** (`@openzeppelin/contracts-upgradeable`)
  - **v4 legacy import compatibility aliases** (`security/ReentrancyGuard.sol`, `security/Pausable.sol`, `security/PullPayment.sol`, `PausableUpgradeable.sol`, `utils/Counters.sol`, and `utils/math/SafeMath.sol`)
- Built-in **OpenZeppelin Library Browser** (accessible from the file explorer, `Ctrl+K`, or typing `oz` in the terminal) to search, filter, preview real source code, copy imports, insert imports into the active file, or open a copy in the workspace.
- **Solidity Flattener** and **Deployment Gas Estimator**.

### 3. Local Blockchain Explorer (Etherscan-Style)
- Simulated local EVM node with funded test accounts, block mining, and chain reset.
- **Overview dashboard** displaying Latest Blocks, Latest Transactions, Verified Contracts, ERC-20 Token Transfers, NFT Transfers, Internal Traces, and Emitted Events.
- Detailed inspection modals for blocks, transactions, receipts, contracts, and logs.
- **One-Click Deploy Wizard** supporting constructor arguments, ETH value, and multi-network selection profiles.

### 4. Zero-API-Key Security Auditor & Code Doctor
- **Offline SWC + SmartBugs-inspired vulnerability scanner** (reentrancy, `tx.origin`, unchecked low-level calls, missing access control, timestamp dependence, etc.) with severity classification, security score, explanations, and fix guidance.
- **Code Doctor** for catching typos, suspicious markers, and common pitfalls with one-click auto-fixes.
- **Split Test Contract Workbench** — view the original contract on the left and the generated security test contract on the right to validate fixes without modifying the original file.

### 5. Bytecode, Gas & Analytics
- **Bytecode Analysis**: creation vs. runtime bytecode breakdown, opcode disassembly, CBOR metadata detection, risky opcode flagging, method selectors, storage layout, and EIP-170 / EIP-3860 contract size limit checks.
- **Analytics Dashboard**: real-time gas price tracker (Gwei) with congestion alerts, contract quality metrics, and portfolio tracking.

### 6. Web3, MultiSig & Zero-Knowledge Utilities
- **Merkle Inclusion Proof (Keccak-256)** generator and verifier.
- **Groth16 BN254 Signal & Point Verifier**.
- **2-of-3 MultiSig Treasury** proposal creation, signing, and execution.
- **ETH / Gwei / Wei Unit Converter** & **EIP-55 Address Checksum Validator**.
- **4-Byte Function/Event Selector & Keccak-256 Hasher**.
- **ABI Calldata Encoder & Decoder** powered by `ethers` v6.

### 7. Desktop Packaging Support
- Includes a **Desktop Export** view with ready-to-download zero-port Electron IPC templates (`electron-main.cjs`, `preload.cjs`, `electron-builder.json`).
- Lazy-loads `solc` only on compile and skips spawning a local HTTP server inside the desktop shell for fast startup.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS 4, Monaco Editor, Recharts, Lucide React |
| **Web3 & Crypto** | `ethers` v6, `solc` 0.9.0, `@openzeppelin/contracts` v5.6.1, `@openzeppelin/contracts-upgradeable` v5.6.1 |
| **Backend / Engine** | Express 4 (web dev/prod mode), Electron IPC bridge (`src/lib/desktopBridge.ts`) for desktop builds |
| **Testing** | Node.js built-in test runner (`node:test`) via `tsx` |

---

## Quick Start

### Prerequisites
- **Node.js** 18+ (20+ recommended)
- **npm** 9+

# IF you don't want to create software then you can download ready  to use software in release saction which have 2 software 1st setup software and 2nd full bundle software

# Note:- This exe software is made for window If you want to use in linux then follow then intructions in below

### Installation & Development

```bash
git clone https://github.com/mrglitchbz2/evm-studio
cd EVM-Studio
cd evm-studio
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Express + Vite development server on port `3000` |
| `npm run build` | Build production frontend bundle into `dist/` |
| `npm run start` | Run the production server (`node server.ts`) |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npx tsx --test src/lib/studio.test.ts` | Run the unit test suite (auditor, doctor, EVM, ZK, bytecode, ABI, Solidity catalog) |

---

## Built-In Terminal Commands

Type `help` in the IDE terminal to see all supported commands:

```text
compile | audit | deploy | flatten | oz | gas | doctor | solc
mine | accounts | blocks | networks | version | status | reset | clear
```

---

## Local Backend API Endpoints

When running in web mode (`server.ts`), the following endpoints are exposed:

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Backend health check |
| `GET` | `/api/compiler-info` | Active offline `solc` & OpenZeppelin version metadata |
| `POST` | `/api/compile` | Compile Solidity sources with OpenZeppelin & legacy alias resolution |
| `GET` | `/api/openzeppelin-index` | List all 312 installed OpenZeppelin standard & upgradeable contracts |
| `GET` | `/api/openzeppelin-source?path=...` | Fetch source code of an OpenZeppelin contract (path-traversal protected) |

*(In Electron desktop builds, these calls automatically switch to zero-port IPC handlers via `src/lib/desktopBridge.ts`.)*

---

## Project Structure

```text
├── index.html                  # App entry & metadata
├── metadata.json               # App name & capability metadata
├── package.json                # Dependencies & scripts
├── server.ts                   # Offline solc compiler & OpenZeppelin resolver API
├── vite.config.ts              # Vite build config (relative base for desktop EXE)
└── src/
    ├── App.tsx                 # Main workspace shell & terminal commands
    ├── main.tsx                # React mount
    ├── index.css               # Tailwind CSS entry
    ├── components/
    │   ├── AnalyticsView.tsx       # Gas tracker & developer analytics
    │   ├── AuditorView.tsx         # Security audit reports & SWC findings
    │   ├── BytecodeInspector.tsx   # Opcodes, selectors, CBOR & size limits
    │   ├── CommandPalette.tsx      # Ctrl+K command palette
    │   ├── DeployWizardModal.tsx   # Contract deployment wizard
    │   ├── DesktopExportView.tsx   # Windows Electron EXE export templates
    │   ├── ExplorerView.tsx        # Etherscan-style local blockchain explorer
    │   ├── FileExplorer.tsx        # Workspace tree & OpenZeppelin Library button
    │   ├── OpenZeppelinModal.tsx   # Offline OpenZeppelin contract browser
    │   ├── RightWorkbench.tsx      # Compiler, Deploy & Doctor side panel
    │   ├── SolidityEditor.tsx      # Monaco Solidity editor
    │   ├── SplitTestView.tsx       # Original vs. Test contract split view
    │   ├── TerminalPanel.tsx       # Terminal, Problems & Bytecode tabs
    │   └── ToolsView.tsx           # Merkle, Groth16, MultiSig, ABI & Unit tools
    ├── lib/
    │   ├── bytecodeAnalyzer.ts     # Opcode disassembly & metadata parser
    │   ├── codeDoctor.ts           # Static diagnostics & auto-fix rules
    │   ├── desktopBridge.ts        # Automatic Electron IPC / HTTP bridge
    │   ├── electronTemplates.ts    # Zero-port Electron main/preload/builder configs
    │   ├── localEvm.ts             # Simulated local EVM blockchain engine
    │   ├── securityAuditor.ts      # Zero-API-key SWC security auditor
    │   ├── solidityUtils.ts        # Flattener, gas estimator & ABI codec
    │   ├── solidityVersions.ts     # 106-release Solidity catalog (0.4.0–0.9.0)
    │   ├── studio.test.ts          # Unit tests (node:test)
    │   ├── testGenerator.ts        # Security test contract generator
    │   └── zkEngine.ts             # Keccak-256 Merkle & Groth16 validator
    ├── data/
    │   └── seedWorkspace.ts        # Sample contracts & test files
    └── types/
        └── studio.ts               # Shared TypeScript interfaces
```

---

## Packaging for Windows Desktop (PowerShell)

### Fast Zero-Port Installer (Electron IPC)
1. Open the **Desktop** tab inside EVM Studio and download `electron-main.cjs`, `preload.cjs`, and `electron-builder.json` into the project root.
2. Run in **Windows PowerShell** (compatible with PowerShell 5.1 & 7):

```powershell
npm install
npm install --save-dev electron electron-builder
npm pkg set main="electron-main.cjs"
npm run build
npx electron-builder --win nsis --x64 --config electron-builder.json
```

Output installer: `release\EVM-Studio-Setup-2.0.0.exe`

> **Note:** Electron ships Chromium internally, so if you ever need a tiny (~10–15 MB) single native `.exe` without Chromium DLLs or an installer, package the frontend with **Tauri v2** (using Windows WebView2) and a browser-side WASM compiler bundle.

---

## Security & Notes

- **No external API keys required** — compilation, OpenZeppelin resolution, security auditing, code doctor checks, and local blockchain simulation all run locally.
- The built-in blockchain is a **local simulation** for development, testing, and auditing. Always perform independent professional audits and testnet verification before deploying contracts with real funds.

---

## License

MIT License

Copyright (c) 2026 Mr-Glitch

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
