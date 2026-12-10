const { app, BrowserWindow, ipcMain, Tray, Menu } = require('electron');
const { fork, execFile } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const Store = require('electron-store');

// Handle --quit argument sent by NSIS during reinstall
if (process.argv.includes('--quit')) {
  app.quit();
  process.exit(0);
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

const store = new Store();
let mainWindow = null;
let tray = null;
let agentProcess = null;
let agentRunning = false;

// ─── PATHS ───────────────────────────────────────────────────────────────────
const IS_PACKAGED = app.isPackaged;
const RESOURCES_PATH = IS_PACKAGED
  ? path.join(process.resourcesPath, 'app')
  : path.join(__dirname, '..');

const PATHS = {
  agent: IS_PACKAGED
    ? path.join(RESOURCES_PATH, 'agent.js')
    : path.join(__dirname, '../agent-test/agent.js'),
  panel: IS_PACKAGED
    ? path.join(RESOURCES_PATH, 'panel', 'index.html')
    : path.join(__dirname, 'panel', 'index.html'),
  panelDir: IS_PACKAGED
    ? path.join(RESOURCES_PATH, 'panel')
    : path.join(__dirname, 'panel'),
  patchright: IS_PACKAGED
    ? path.join(RESOURCES_PATH, 'node_modules', 'patchright', 'cli.js')
    : path.join(__dirname, 'node_modules', 'patchright', 'cli.js'),
  loading: path.join(__dirname, 'loading.html'),
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

let panelServer = null;
let panelServerPort = null;

function startPanelServer(panelDir) {
  return new Promise((resolve, reject) => {
    panelServer = http.createServer((req, res) => {
      let reqPath = req.url.split('?')[0];
      if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

      console.log('[PANEL SERVER]', req.method, reqPath);

      const serveFile = (filePath) => {
        try {
          const ext = path.extname(filePath).toLowerCase();
          const contentType = MIME_TYPES[ext] || 'application/octet-stream';
          res.writeHead(200, { 'Content-Type': contentType });
          fs.createReadStream(filePath).pipe(res);
        } catch (err) {
          console.error('[PANEL SERVER] Stream error:', err.message);
          res.writeHead(500);
          res.end('Internal server error');
        }
      };

      const serveFallback = () => {
        const indexPath = path.join(panelDir, 'index.html');
        if (fs.existsSync(indexPath)) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          fs.createReadStream(indexPath).pipe(res);
        } else {
          res.writeHead(404);
          res.end('Not found');
        }
      };

      const filePath = path.join(panelDir, reqPath);

      // 1. Exact file match — covers /_next/static/chunks/xxx.js and other assets
      if (fs.existsSync(filePath)) {
        try {
          const stat = fs.statSync(filePath);
          if (!stat.isDirectory()) {
            serveFile(filePath);
            return;
          }
        } catch (err) { /* fall through */ }
      }

      // 2. Try path + .html — this is the critical fix for Next.js routes:
      //    /login → login.html, /dashboard → dashboard.html, /admin → admin.html
      const cleanPath = reqPath.replace(/\/$/, '');
      const htmlPath = path.join(panelDir, cleanPath + '.html');
      if (fs.existsSync(htmlPath)) {
        try {
          const hstat = fs.statSync(htmlPath);
          if (!hstat.isDirectory()) {
            console.log('[PANEL SERVER] Serving route HTML:', cleanPath + '.html');
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            fs.createReadStream(htmlPath).pipe(res);
            return;
          }
        } catch (err) { /* fall through */ }
      }

      // 3. Try path/index.html
      const dirIndex = path.join(panelDir, cleanPath, 'index.html');
      if (fs.existsSync(dirIndex)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(dirIndex).pipe(res);
        return;
      }

      // 4. SPA fallback — unknown routes handled by client-side router
      console.log('[PANEL SERVER] Fallback to index.html for:', reqPath);
      serveFallback();
    });

    panelServer.listen(0, '127.0.0.1', () => {
      panelServerPort = panelServer.address().port;
      console.log('[PANEL SERVER] Started on http://127.0.0.1:' + panelServerPort);
      console.log('[PANEL SERVER] Serving from:', panelDir);
      resolve(panelServerPort);
    });

    panelServer.on('error', (err) => {
      console.error('[PANEL SERVER] Server error:', err);
      reject(err);
    });
  });
}

// ─── MACHINE ID ──────────────────────────────────────────────────────────────
function getMachineId() {
  let machineId = store.get('machineId');
  if (!machineId) {
    machineId = uuidv4();
    store.set('machineId', machineId);
  }
  return machineId;
}

// ─── BROWSER CHECK ───────────────────────────────────────────────────────────
function isBrowserInstalled() {
  const homeDir = process.env.HOME || process.env.USERPROFILE;
  const browserPath = path.join(homeDir, '.patchright', 'ms-playwright');
  if (!fs.existsSync(browserPath)) return false;
  const chromiumDirs = fs.readdirSync(browserPath).filter(d => d.startsWith('chromium-'));
  return chromiumDirs.length > 0;
}

function installBrowser() {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(PATHS.patchright)) {
      return reject(new Error('Patchright CLI not found at: ' + PATHS.patchright));
    }

    // Execute patchright CLI via node (since cli.js needs node to run)
    const installer = execFile(process.execPath, [PATHS.patchright, 'install', 'chromium'], {
      timeout: 300000, // 5 minutes
    });

    installer.stdout?.on('data', (data) => {
      if (mainWindow) {
        mainWindow.webContents.send('agent-log', data.toString());
      }
    });

    installer.stderr?.on('data', (data) => {
      if (mainWindow) {
        mainWindow.webContents.send('agent-log', data.toString());
      }
    });

    installer.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Browser installation failed with code ${code}`));
      }
    });

    installer.on('error', reject);
  });
}

// ─── AGENT PROCESS ───────────────────────────────────────────────────────────
function startAgent(config) {
  if (agentProcess) {
    stopAgent();
  }

  if (!fs.existsSync(PATHS.agent)) {
    if (mainWindow) {
      mainWindow.webContents.send('agent-log', `[ERROR] agent.js not found at ${PATHS.agent}\n`);
    }
    return;
  }

  agentProcess = fork(PATHS.agent, [], {
    env: {
      ...process.env,
      SERVER_URL: config.serverUrl,
      AGENT_EMAIL: config.email,
      AGENT_PASSWORD: config.password,
      ELECTRON_RUN_AS_NODE: '1',
    },
    stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
  });

  agentRunning = true;

  agentProcess.stdout?.on('data', (data) => {
    if (mainWindow) {
      mainWindow.webContents.send('agent-log', data.toString());
    }
  });

  agentProcess.stderr?.on('data', (data) => {
    if (mainWindow) {
      mainWindow.webContents.send('agent-log', data.toString());
    }
  });

  agentProcess.on('exit', (code) => {
    agentRunning = false;
    agentProcess = null;

    if (mainWindow) {
      mainWindow.webContents.send('agent-status', { running: false });

      if (code === 2) {
        mainWindow.webContents.send('agent-log', '\n[WARNING] Account already active on another device.\n');
      } else if (code !== 0 && code !== null) {
        mainWindow.webContents.send('agent-log', `\n[ERROR] Agent exited with code ${code}\n`);
      }
    }
  });

  if (mainWindow) {
    mainWindow.webContents.send('agent-status', { running: true });
  }
}

function stopAgent() {
  if (agentProcess) {
    agentProcess.kill();
    agentProcess = null;
    agentRunning = false;

    if (mainWindow) {
      mainWindow.webContents.send('agent-status', { running: false });
    }
  }
}

// ─── WINDOW ──────────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false, // Allow file:// to call https://
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Open DevTools for debugging (can be removed in production)
  mainWindow.webContents.openDevTools();

  // Log page load events
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error('[FIONA] Page failed to load:', validatedURL, errorCode, errorDescription);
  });

  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[FIONA] Page loaded successfully');
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log('[RENDERER]', message);
  });

  // Load splash screen first
  mainWindow.loadFile(PATHS.loading);

  // Start local HTTP server so Next.js /_next/ paths resolve correctly
  startPanelServer(PATHS.panelDir).then((port) => {
    setTimeout(() => {
      if (mainWindow) {
        const url = `http://127.0.0.1:${port}/`;
        console.log('[FIONA] Loading panel from:', url);
        mainWindow.loadURL(url);
      }
    }, 800);
  }).catch((err) => {
    console.error('[FIONA] Panel server failed:', err);
    console.log('[FIONA] Falling back to file:// protocol');
    setTimeout(() => {
      if (mainWindow) {
        mainWindow.loadFile(PATHS.panel);
      }
    }, 800);
  });

  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ─── TRAY ────────────────────────────────────────────────────────────────────
function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'icon.ico');
  
  if (!fs.existsSync(iconPath)) {
    console.warn('Tray icon not found, skipping tray creation');
    return;
  }

  tray = new Tray(iconPath);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open FIONA',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
        }
      },
    },
    {
      label: 'Quit',
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setToolTip('FIONA Agent');
  tray.setContextMenu(contextMenu);

  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
    }
  });
}

// ─── IPC HANDLERS ────────────────────────────────────────────────────────────
ipcMain.handle('get-machine-id', () => {
  return getMachineId();
});

ipcMain.handle('agent-running', () => {
  return agentRunning;
});

ipcMain.handle('stop-agent', () => {
  stopAgent();
  return { ok: true };
});

ipcMain.handle('logout', () => {
  stopAgent();
  return { ok: true };
});

ipcMain.handle('post-login', async (event, data) => {
  try {
    const { role, config } = data;

    if (role === 'TECHNICIAN' && !isBrowserInstalled()) {
      // Browser install is non-blocking — navigate to dashboard immediately
      // Agent starts automatically once browser is ready
      if (mainWindow) {
        mainWindow.webContents.send('agent-log', '[FIONA] Downloading Chromium in background...\n');
      }
      installBrowser()
        .then(() => {
          if (mainWindow) {
            mainWindow.webContents.send('agent-log', '[FIONA] Chromium ready. Starting agent...\n');
          }
          startAgent(config);
          if (mainWindow) {
            mainWindow.webContents.send('agent-status', { running: agentRunning });
          }
        })
        .catch((err) => {
          if (mainWindow) {
            mainWindow.webContents.send('agent-log', `[FIONA] Browser install failed: ${err.message}\n`);
          }
        });
    } else {
      // Browser already installed (TECHNICIAN) or ADMIN role — start agent now
      startAgent(config);
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});

// ─── APP LIFECYCLE ───────────────────────────────────────────────────────────
app.whenReady().then(() => {
  createWindow();
  createTray();
});

app.on('window-all-closed', () => {
  // Keep app running in background
});

app.on('before-quit', () => {
  app.isQuitting = true;
  stopAgent();
  if (panelServer) {
    panelServer.close();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  } else {
    mainWindow.show();
  }
});
