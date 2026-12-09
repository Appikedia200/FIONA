# FIONA Electron App - Complete Deployment Guide

## 🎯 What Was Built

A professional Electron desktop application with:

### Core Features
✅ **Full React Panel** - Entire web interface embedded  
✅ **Agent Process** - Background automation via agent.js  
✅ **Machine ID Lock** - One device per technician account  
✅ **Desktop-Only Login** - Technicians blocked from web  
✅ **Browser Auto-Install** - Patchright Chromium on first run  
✅ **System Tray** - Hide to tray, never truly closes  
✅ **Subscription System** - BTC/USDT payments with admin approval  
✅ **Login Tracking** - Session history with device info  
✅ **Device Conflict Detection** - One active agent per account  

## 📁 Files Created

### Electron App (`agent-electron/`)
```
agent-electron/
├── package.json              ✅ Dependencies & build config
├── main.js                   ✅ Main Electron process
├── preload.js                ✅ IPC bridge (secure)
├── loading.html              ✅ Splash screen
├── README.md                 ✅ Full documentation
└── assets/
    └── ICON-README.txt       ✅ Icon instructions
```

### Backend Updates
```
backend/
├── prisma/schema.prisma      ✅ Added 4 models + 3 enums
├── src/
│   ├── index.ts              ✅ CORS + routes registered
│   ├── middleware/
│   │   └── subscription.middleware.ts  ✅ NEW
│   ├── routes/
│   │   ├── admin/
│   │   │   └── billing.routes.ts       ✅ NEW (11 endpoints)
│   │   └── technician/
│   │       └── billing.routes.ts       ✅ NEW (2 endpoints)
│   └── services/
│       ├── auth.service.ts   ✅ Login logic updated
│       └── websocket.service.ts  ✅ Conflict detection
└── agent-test/
    └── agent.js              ✅ Conflict handler added
```

## 🗄️ Database Schema Changes

### New Models

**LoginSession** - Track every login with device info
```prisma
- id, userId, ip, userAgent, deviceType
- machineId, pcName, loggedInAt, loggedOutAt, isActive
```

**Subscription** - Per-user subscription status
```prisma
- id, userId, status (ACTIVE/EXPIRED/PENDING)
- isLifetime, expiresAt, createdAt, updatedAt
```

**Payment** - Payment submissions from technicians
```prisma
- id, userId, amount, currency (BTC/USDT), txHash
- status (PENDING/CONFIRMED/REJECTED)
- confirmedAt, confirmedBy, subscriptionMonths
```

**AdminSettings** - Singleton for wallet addresses and prices
```prisma
- id ("singleton"), btcWallet, usdtWallet
- priceUsdt, priceBtc, updatedAt
```

### Updated Models

**User** - Added device tracking fields
```prisma
+ machineId      String?    // UUID locked to device
+ pcName         String?    // Computer name
+ lastSeenAt     DateTime?  // Last agent connection
+ loginSessions  LoginSession[]
+ subscription   Subscription?
+ payments       Payment[]
```

## 🔧 Backend API Endpoints

### Admin Billing (`/api/admin/billing`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/overview` | All technicians + subscriptions + logins |
| GET | `/payments/pending` | Pending payment approvals |
| POST | `/payments/:id/confirm` | Approve payment → activate subscription |
| POST | `/payments/:id/reject` | Reject payment |
| POST | `/users/:id/lifetime` | Grant lifetime subscription |
| GET | `/settings` | Get BTC/USDT wallets & prices |
| POST | `/settings` | Update wallets & prices |
| GET | `/logins` | Last 200 login sessions |
| DELETE | `/users/:id/device` | Clear machine ID lock |

### Technician Billing (`/api/technician/billing`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/status` | Subscription + payments + wallets |
| POST | `/payment` | Submit payment proof |

## 🚀 Deployment Steps

### STEP 1: Backend Deployment (VPS)

```bash
# 1. Upload updated files to VPS
scp backend/prisma/schema.prisma user@vps:/path/to/backend/prisma/
scp backend/src/index.ts user@vps:/path/to/backend/src/
scp backend/src/middleware/subscription.middleware.ts user@vps:/path/to/backend/src/middleware/
scp backend/src/routes/admin/billing.routes.ts user@vps:/path/to/backend/src/routes/admin/
scp backend/src/routes/technician/billing.routes.ts user@vps:/path/to/backend/src/routes/technician/
scp backend/src/services/auth.service.ts user@vps:/path/to/backend/src/services/
scp backend/src/services/websocket.service.ts user@vps:/path/to/backend/src/services/
scp backend/agent-test/agent.js user@vps:/path/to/backend/agent-test/

# 2. SSH into VPS
ssh user@vps

# 3. Navigate to backend
cd /path/to/backend

# 4. Run database migration
npx prisma migrate dev --name add-billing-login-tracking

# 5. Generate Prisma client
npx prisma generate

# 6. Build backend
npm run build

# 7. Restart PM2
pm2 restart fiona-backend

# 8. Verify
pm2 logs fiona-backend
```

### STEP 2: Frontend Build (Local)

```bash
# Navigate to frontend directory
cd c:\Users\happy\OneDrive\Desktop\prxyauth-desktop-1.2.4\frontend

# Build with production API URL
$env:VITE_API_URL="https://api.fioona.org"
npm run build

# Copy to Electron app
Copy-Item -Recurse -Force dist\* ..\agent-electron\panel\
```

### STEP 3: Electron Build (Local)

```bash
# Navigate to electron directory
cd c:\Users\happy\OneDrive\Desktop\prxyauth-desktop-1.2.4\agent-electron

# Install dependencies
npm install

# [OPTIONAL] Add icon
# Place icon.ico in assets/ folder (see assets/ICON-README.txt)

# Build Windows installer
npm run build
```

Output: `agent-electron/dist/FIONA Agent Setup 1.0.0.exe`

### STEP 4: Initial Admin Setup

After deployment, an admin must configure billing settings:

```bash
# Login as admin
# Navigate to: /admin/billing/settings

# Set wallet addresses:
BTC Wallet:  bc1q...
USDT Wallet: 0x...

# Set prices:
Price (USDT): $50 per month
Price (BTC):  0.0005 BTC per month

# Save settings
```

## 🔐 Security Architecture

### Machine ID Locking
1. **First Login**: Desktop app generates UUID → stored in Electron Store
2. **Backend Receives**: `machineId` sent with login request
3. **Database Check**: If `user.machineId` exists and differs → reject login
4. **Lock Device**: If first device, save `machineId` to user record
5. **Admin Override**: Can clear `machineId` via DELETE `/users/:id/device`

### Desktop-Only Enforcement
```typescript
// In auth.service.ts login()
const isElectron = !!(data.machineId);
if (user.role === 'TECHNICIAN' && !isElectron) {
  throw { code: 'DESKTOP_ONLY', message: '...' };
}
```

### Device Conflict Detection
```typescript
// In websocket.service.ts
socket.on('agent-ready', (data) => {
  const existing = agentSockets.get(data.userId);
  if (existing && existing !== socket.id) {
    socket.emit('agent-conflict', { message: '...' });
    socket.disconnect(true);
  }
});

// In agent.js
socket.on('agent-conflict', () => {
  process.exit(2); // Exit code 2 = conflict
});
```

### Subscription Middleware
```typescript
// Applied to ALL /api/technician/* routes
app.use('/api/technician', requireAuth, requireActiveSubscription);

// Middleware checks:
1. Is user authenticated?
2. Is role TECHNICIAN? (skip for ADMIN)
3. Does subscription exist and status = ACTIVE?
4. If not lifetime, is expiresAt > now?
5. Return 402 Payment Required if any check fails
```

## 📊 Payment Flow

### Technician Side
1. Login to desktop app
2. Navigate to Billing page
3. View subscription status:
   - Days remaining
   - Payment history
   - BTC/USDT wallet addresses
4. Send payment via blockchain
5. Submit payment proof:
   - Amount
   - Currency (BTC or USDT)
   - Transaction hash
   - Subscription months (1-12)
6. Wait for admin approval

### Admin Side
1. Navigate to Admin → Billing → Pending Payments
2. View payment submissions with:
   - Technician name
   - Amount & currency
   - Transaction hash
   - Requested subscription months
3. Verify transaction on blockchain explorer
4. Click "Confirm" or "Reject"
5. On confirm:
   - Payment status → CONFIRMED
   - Subscription created/extended
   - Technician gets access

## 🧪 Testing Checklist

### Desktop App
- [ ] App starts and loads panel
- [ ] Splash screen shows for ~800ms
- [ ] Machine ID generated and persists
- [ ] System tray icon visible
- [ ] Window hides to tray on close
- [ ] Tray "Open" shows window
- [ ] Tray "Quit" exits app

### Authentication
- [ ] Admin can login from web
- [ ] Admin can login from desktop
- [ ] Technician blocked from web login
- [ ] Technician can login from desktop
- [ ] Machine ID lock works (reject 2nd device)
- [ ] Login session created in DB

### Agent Process
- [ ] Browser installs on first run
- [ ] Agent starts after login
- [ ] Agent connects to backend
- [ ] Profiles launch correctly
- [ ] Device conflict detection works
- [ ] Agent exits with code 2 on conflict

### Billing System
- [ ] Technician can view subscription status
- [ ] Technician can submit payment
- [ ] Admin can see pending payments
- [ ] Admin can confirm payment
- [ ] Subscription activated after confirm
- [ ] API blocked when subscription expired
- [ ] Lifetime subscription works

### Subscription Middleware
- [ ] Admin bypasses subscription check
- [ ] Technician with no subscription blocked (402)
- [ ] Technician with expired subscription blocked
- [ ] Technician with active subscription allowed
- [ ] Lifetime subscription never expires

## 🐛 Troubleshooting

### "Cannot find module '@prisma/client'"
```bash
cd backend
npx prisma generate
npm run build
```

### "Payment Required" on API calls
- Check subscription status: GET `/api/technician/billing/status`
- Verify subscription is ACTIVE and not expired
- Contact admin to approve payment

### "Account registered to another device"
- Admin must clear device lock
- Or uninstall and reinstall on current device

### Browser installation fails
```bash
cd agent-electron
npx patchright install chromium
```

### Agent won't start
- Check backend is reachable
- Verify credentials are correct
- Check subscription is active
- View logs in app console

## 📚 Additional Resources

### Documentation Files
- `agent-electron/README.md` - Complete Electron documentation
- `agent-electron/assets/ICON-README.txt` - Icon setup guide
- Backend API docs in route files

### Key Code Locations

**Machine ID Generation**: `agent-electron/main.js` line 29-36  
**Device Lock Check**: `backend/src/services/auth.service.ts` line 90-108  
**Subscription Middleware**: `backend/src/middleware/subscription.middleware.ts`  
**Payment Confirmation**: `backend/src/routes/admin/billing.routes.ts` line 70-130  
**Conflict Detection**: `backend/src/services/websocket.service.ts` line 49-62  

## ✅ Completion Checklist

### Backend (VPS)
- [ ] Database migrated
- [ ] Prisma client generated
- [ ] Backend built and restarted
- [ ] No errors in PM2 logs
- [ ] New routes accessible

### Frontend
- [ ] Built with production API URL
- [ ] Copied to agent-electron/panel/
- [ ] No build errors

### Electron
- [ ] Dependencies installed
- [ ] Icon added (optional)
- [ ] Built successfully
- [ ] Installer created
- [ ] Tested on Windows

### Admin Setup
- [ ] Billing settings configured
- [ ] BTC/USDT wallets set
- [ ] Prices configured
- [ ] Test payment flow

---

## 🎉 You're Done!

The FIONA desktop app is now ready for distribution. Distribute `FIONA Agent Setup 1.0.0.exe` to your technicians.

**First-time setup for technicians:**
1. Install FIONA Agent.exe
2. Login with credentials
3. Wait for browser installation (~2-5 mins)
4. Navigate to Billing page
5. Submit payment proof
6. Wait for admin approval
7. Start using the platform!
