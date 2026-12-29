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

### Try backend failover locally

Run both Rust backends with the same `DATABASE_URL`. In one terminal use `ORDERBOOK_BIND_ADDR=127.0.0.1:3000 cargo run -- --standby --auto-promote`. In a second terminal use the same command with `ORDERBOOK_BIND_ADDR=127.0.0.1:3002`. Then set the UI's backend URLs and restart the UI:

```dotenv
ORDERBOOK_API_URL=http://127.0.0.1:3000
ORDERBOOK_STANDBY_API_URL=http://127.0.0.1:3002
```

The proxy checks which backend answers `/health` before forwarding a request. Stop the active process and watch the order book reconnect to the promoted backend. The URL labels are just the order in which the proxy checks the instances. With only `ORDERBOOK_API_URL` set, the proxy sends requests directly to that backend.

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
