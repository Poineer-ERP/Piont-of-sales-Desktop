const { app, Menu, dialog, shell } = require('electron');
const path = require('path');
const fs   = require('fs');

// Zoom steps the View menu walks through. 1 = 100%.
const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];

const statePath = () => path.join(app.getPath('userData'), 'ui-state.json');

function readState() {
  try {
    return JSON.parse(fs.readFileSync(statePath(), 'utf-8'));
  } catch (e) {
    return {};
  }
}

function writeState(patch) {
  try {
    fs.writeFileSync(statePath(), JSON.stringify({ ...readState(), ...patch }), 'utf-8');
  } catch (e) {
    console.log('Could not save UI state:', e.message);
  }
}

function savedZoomFactor() {
  const zoom = Number(readState().zoomFactor);
  return zoom > 0 ? zoom : 1;
}

function currentFactor(win) {
  return win.webContents.getZoomFactor();
}

function applyZoom(win, factor) {
  const clamped = Math.min(ZOOM_STEPS[ZOOM_STEPS.length - 1], Math.max(ZOOM_STEPS[0], factor));
  win.webContents.setZoomFactor(clamped);
  writeState({ zoomFactor: clamped });
}

function stepZoom(win, direction) {
  const current = currentFactor(win);
  const next = direction > 0
    ? ZOOM_STEPS.find(s => s > current + 0.001)
    : [...ZOOM_STEPS].reverse().find(s => s < current - 0.001);
  applyZoom(win, next || current);
}

// Restore the cashier's last zoom every time the page (re)loads.
function restoreZoom(win) {
  win.webContents.on('did-finish-load', () => {
    win.webContents.setZoomFactor(savedZoomFactor());
  });
  // Ctrl + mouse wheel is handled by Chromium; keep our saved value in sync.
  win.webContents.on('zoom-changed', () => {
    setImmediate(() => writeState({ zoomFactor: currentFactor(win) }));
  });
}

function buildMenu(win) {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Print…',
          accelerator: 'CmdOrCtrl+P',
          click: () => win.webContents.print({})
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo', label: 'Undo' },
        { role: 'redo', label: 'Redo' },
        { type: 'separator' },
        { role: 'cut', label: 'Cut' },
        { role: 'copy', label: 'Copy' },
        { role: 'paste', label: 'Paste' },
        { role: 'selectAll', label: 'Select All' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload', label: 'Reload' },
        { role: 'forceReload', label: 'Force Reload' },
        { type: 'separator' },
        {
          label: 'Zoom In',
          accelerator: 'CmdOrCtrl+Plus',
          click: () => stepZoom(win, +1)
        },
        // Ctrl+= so the user does not have to hold Shift on most keyboards.
        {
          label: 'Zoom In',
          accelerator: 'CmdOrCtrl+=',
          visible: false,
          click: () => stepZoom(win, +1)
        },
        {
          label: 'Zoom Out',
          accelerator: 'CmdOrCtrl+-',
          click: () => stepZoom(win, -1)
        },
        {
          label: 'Reset Zoom (100%)',
          accelerator: 'CmdOrCtrl+0',
          click: () => applyZoom(win, 1)
        },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Toggle Full Screen' },
        {
          label: 'Hide Menu Bar (press Alt to show)',
          type: 'checkbox',
          checked: win.isMenuBarAutoHide(),
          accelerator: 'CmdOrCtrl+Shift+M',
          click: (item) => {
            win.setMenuBarVisibility(!item.checked);
            win.setAutoHideMenuBar(item.checked);
          }
        },
        { type: 'separator' },
        { role: 'toggleDevTools', label: 'Developer Tools' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize', label: 'Minimize' },
        {
          label: 'Maximize / Restore',
          click: () => (win.isMaximized() ? win.unmaximize() : win.maximize())
        },
        { role: 'close', label: 'Close' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About',
          click: () => {
            dialog.showMessageBox(win, {
              type: 'info',
              title: 'Qeyam Point Of Sales',
              message: 'Qeyam Point Of Sales',
              detail: `Version ${app.getVersion()}\nElectron ${process.versions.electron}\nChromium ${process.versions.chrome}`,
              buttons: ['OK']
            });
          }
        },
        {
          label: 'Open Logs Folder',
          click: () => shell.openPath(app.getPath('userData'))
        }
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

module.exports = { buildMenu, restoreZoom, savedZoomFactor };
