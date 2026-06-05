# Stopping the Credit Risk App Servers

The app runs two servers:
- **Backend** (Flask) on port `5001`
- **Frontend** (Next.js) on port `3000`

## Quick stop (one-liner)

```bash
lsof -ti:5001,3000 | xargs kill 2>/dev/null
```

Finds whatever is listening on both ports and stops them.

## Stop individually

```bash
# Backend only
lsof -ti:5001 | xargs kill 2>/dev/null

# Frontend only
lsof -ti:3000 | xargs kill 2>/dev/null
```

## Force kill (if a process is stuck)

```bash
lsof -ti:500

000 | xargs kill -9 2>/dev/null
```

## Verify nothing is still running

```bash
lsof -i:5001 -i:3000
```

If you see no output, both servers are stopped.

## If you started them in a terminal

Just press **`Ctrl + C`** in that terminal.

## Starting them again later

```bash
cd "/Users/abeer/Documents/Plaksha Code/credit-app"
./start.sh
```
