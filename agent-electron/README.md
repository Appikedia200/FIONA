# FIONA Desktop Agent

Professional Electron application bundling the React web panel + agent.js background process.

## Features

- ✅ Full React panel embedded in Electron
- ✅ Agent.js runs as background child process
- ✅ Machine ID locking for technician accounts
- ✅ Desktop-only restriction for technicians
- ✅ Browser auto-installation (Patchright Chromium)
- ✅ System tray with hide-to-tray support
- ✅ Login session tracking
- ✅ Subscription/billing system
- ✅ Device conflict detection

## Build Steps

### 1. Build Frontend Panel

```bash
cd ../frontend
VITE_API_URL=https://api.fioona.org npm run build
cp -r dist ../agent-electron/panel
```

### 2. Install Electron Dependencies

```bash
cd ../agent-electron
npm install
```

### 3. Create Icon (Optional)

Place a 256x256 PNG icon at `assets/icon.png` and convert to `.ico`:

```bash
# Windows: Use online converter or ImageMagick
# Or just place icon.ico directly in assets/
```

### 4. Build Electron App

```bash
npm run build
```

Output: `dist/FIONA Agent Setup 1.0.0.exe`

## Development Mode

To run in development without building:

```bash
npm start
```

## Backend Requirements

The backend must be updated with the new features:

### 1. Database Migration

```bash
cd backend
npx prisma migrate dev --name add-billing-login-tracking
npx prisma generate
```

### 2. Build & Restart (VPS Only)

```bash
npm run build
pm2 restart fiona-backend
```

## Architecture

### Main Process (`main.js`)
- Manages Electron window and system tray
- Handles agent.js child process lifecycle
- Browser installation check and auto-install
- Machine ID generation and persistence
- IPC communication with renderer

### Preload Script (`preload.js`)
- Exposes `window.fiona` API to renderer
- Secure bridge between main and renderer processes

### Renderer Process (`panel/`)
- Full React web panel built from frontend/
- Uses `window.fiona` API for desktop features

### Agent Process (`agent.js`)
- Runs as forked child process
- Launches authenticated Chrome profiles
- WebSocket connection to backend
- Conflict detection (exit code 2)

## Security Features

### Machine ID Lock
- Technicians can only login from one device
- Machine ID generated on first run, persists forever
- Admin can clear device lock via API

### Desktop-Only Login
- Technicians blocked from web login
- Must use desktop app with machine ID
- Admins can login from both web and desktop

### Subscription Check
- All technician API routes require active subscription
- Lifetime subscriptions supported
- Automatic expiry detection

### Device Conflict Detection
- Only one active agent per account
- WebSocket emits conflict signal
- Agent exits with code 2 on conflict

## IPC API

### `window.fiona` Methods

```javascript
// Check if running in Electron
const isElectron = window.fiona.isElectron; // true

// Get machine ID
const machineId = await window.fiona.getMachineId();

// Post-login hook (called after successful login)
const result = await window.fiona.postLogin({
  role: 'TECHNICIAN',
  config: {
    serverUrl: 'https://api.fioona.org',
    email: 'tech@example.com',
    password: 'password123'
  }
});

// Logout
await window.fiona.logout();

// Stop agent
await window.fiona.stopAgent();

// Check if agent is running
const running = await window.fiona.agentRunning();

// Listen to agent logs
window.fiona.onLog((message) => {
  console.log(message);
});

// Listen to agent status changes
window.fiona.onStatus((status) => {
  console.log('Agent running:', status.running);
});
```

## Billing System

### Payment Flow (Technician)

1. Navigate to billing page
2. View subscription status and wallet addresses
3. Send BTC or USDT payment
4. Submit payment proof (amount, currency, txHash)
5. Wait for admin confirmation

### Admin Approval Flow

1. View pending payments
2. Verify transaction on blockchain
3. Confirm or reject payment
4. On confirm: subscription is activated/extended

### Subscription Status

- **PENDING**: No payment confirmed yet
- **ACTIVE**: Payment confirmed, access granted
- **EXPIRED**: Subscription period ended

### Lifetime Subscriptions

Admins can grant lifetime subscriptions:
- No expiry date
- Status always ACTIVE
- Special badge in UI

## Troubleshooting

### Browser Installation Fails

The app auto-installs Patchright Chromium on first technician login.
If installation fails:

```bash
# Manual installation
cd agent-electron
npx patchright install chromium
```

### Agent Won't Start

Check agent logs in the app console:
- Verify backend is reachable
- Check credentials are correct
- Ensure subscription is active

### "Account already active on another device"

Another agent is running with the same credentials. Options:
1. Close other agent instance
2. Wait 30 seconds for timeout
3. Contact admin to clear device lock

### Device Lock Issues

Admin can clear device lock via API:
```bash
DELETE /api/admin/billing/users/:userId/device
```

This allows technician to register new device.

## File Structure

```
agent-electron/
├── main.js              # Main Electron process
├── preload.js           # IPC bridge
├── loading.html         # Splash screen
├── package.json         # Dependencies & build config
├── assets/
│   └── icon.ico         # App icon
├── panel/               # Built React app (from frontend/dist)
│   ├── index.html
│   └── ...
└── dist/                # Build output
    └── FIONA Agent Setup 1.0.0.exe
```

## Environment Variables

The agent.js process receives these environment variables:

- `SERVER_URL`: Backend API URL (from config)
- `AGENT_EMAIL`: Technician email (from config)
- `AGENT_PASSWORD`: Technician password (from config)
- `ELECTRON_RUN_AS_NODE`: Set to '1' for Node.js mode

## Exit Codes

- `0`: Normal exit
- `1`: Error (generic)
- `2`: Device conflict (account active on another device)

## Notes

- The app runs in background when window is closed (system tray)
- Truly quits only when "Quit" is clicked in tray menu
- Agent process is killed on app quit
- Browser profiles persist in `~/.fiona/profiles/`
- Machine ID stored in Electron Store (persistent)

## Support

For issues or questions:
1. Check backend logs: `pm2 logs fiona-backend`
2. Check agent console output
3. Verify subscription is active
4. Contact your administrator
