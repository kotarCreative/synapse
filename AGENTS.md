# Agent Guidelines for Synapse

## Build & Test Commands
- **Run:** `bun run start` or `bun run src/index.ts`
- **Lint:** `bun run lint` (uses oxlint)
- **Fix lint:** `bun run lint:fix`  
- **Format:** `bun run format`
- **Test:** `bun test` (single test: `bun test <file>`)
- **Install deps:** `bun install`

## Code Style & Conventions
- **Runtime:** Use Bun instead of Node.js (`bun <file>` not `node <file>`)
- **Package manager:** Use `bun` commands, not npm/yarn/pnpm
- **TypeScript:** Strict mode enabled, ES modules only (`"type": "module"`)
- **Imports:** Use named imports where possible, preserve .ts extensions
- **Testing:** Use `import { test, expect } from "bun:test"`
- **File handling:** Prefer `Bun.file()` over `node:fs`
- **Server:** Use `Bun.serve()` with routes, not Express
- **Database:** Use `bun:sqlite`, `Bun.redis`, `Bun.sql` - not external packages
- **Commands:** Use `Bun.$\`command\`` instead of execa
- **Environment:** Bun loads .env automatically - don't use dotenv
- **Frontend:** HTML imports with Bun bundler, not Vite
- **WebSocket:** Use built-in WebSocket API

## Project Structure
- Main entry: `src/index.ts` 
- Uses @opentui/core for CLI rendering
- Uses @opencode-ai/sdk for OpenCode integration
- Uses package-docs/ for supporting documentation of libraries
