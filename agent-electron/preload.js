const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fiona', {
  isElectron: true,
  
  getMachineId: () => ipcRenderer.invoke('get-machine-id'),
  
  postLogin: (data) => ipcRenderer.invoke('post-login', data),
  
  logout: () => ipcRenderer.invoke('logout'),
  
  stopAgent: () => ipcRenderer.invoke('stop-agent'),
  
  agentRunning: () => ipcRenderer.invoke('agent-running'),
  
  onLog: (callback) => {
    ipcRenderer.on('agent-log', (_, message) => callback(message));
  },
  
  onStatus: (callback) => {
    ipcRenderer.on('agent-status', (_, status) => callback(status));
  },
});
