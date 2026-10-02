# ASTRA UI

A spot trading interface for the Rust Orderbook API, with live order books, candlestick charts, order entry, and account balances.

## Local setup

Requires Node.js 22.13+ and the Rust API running on port 3000.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3001. Set `ORDERBOOK_API_URL` in `.env.local` to use a different backend.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local UI on port 3001 |
| `npm run build` | Build to `dist/` |
| `npm start` | Serve the production build |
| `npm run lint` | Check code style |
| `npm run typecheck` | Check TypeScript |

## Deployment

The account selector and admin console are unauthenticated development tools. Add authentication before exposing them publicly.
