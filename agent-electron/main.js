const { app, BrowserWindow, ipcMain, Tray, Menu } = require('electron');
const { fork, execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const Store = require('electron-store');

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
    ? path.join(RESOURCES_PATH, 'panel/index.html')
    : path.join(__dirname, 'panel/index.html'),
  patchright: path.join(
    __dirname,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'patchright.cmd' : 'patchright'
  ),
  loading: path.join(__dirname, 'loading.html'),
};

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
      return reject(new Error('Patchright binary not found'));
    }

    const installer = execFile(PATHS.patchright, ['install', 'chromium'], {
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

  // Load splash screen first
  mainWindow.loadFile(PATHS.loading);

  // Then load panel after delay
  setTimeout(() => {
    mainWindow.loadFile(PATHS.panel);
  }, 800);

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

    if (role === 'TECHNICIAN') {
      // Check if browser is installed
      if (!isBrowserInstalled()) {
        if (mainWindow) {
          mainWindow.webContents.send('agent-log', '[FIONA] Installing Chromium browser...\n');
        }
        await installBrowser();
        if (mainWindow) {
          mainWindow.webContents.send('agent-log', '[FIONA] Browser installation complete!\n');
        }
      }

      // Start agent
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
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  } else {
    mainWindow.show();
  }
});
