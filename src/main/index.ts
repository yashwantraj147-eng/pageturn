import { app, BrowserWindow, Menu, MenuItemConstructorOptions, protocol, nativeTheme } from 'electron';
import path from 'path';
import fs from 'fs';
import fsp from 'fs/promises';
import { initDatabase, getSettings, setSettings, closeDatabase, getBooks } from './database';
import { registerIpcHandlers } from './ipc';
import { seedSampleBooks } from './sample-books';
import { getCoversDir } from './file-import';
import { SUPPORTED_EXTENSIONS } from '../shared/constants';

let mainWindow: BrowserWindow | null = null;
let pendingFilePath: string | null = null;

// Register custom scheme for safely serving cover images across dev (http) and prod (file)
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'pageturn-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

// Ensure single instance
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();

      // Look for a book file in command line arguments
      const fileArg = findFileArg(argv);
      if (fileArg) {
        mainWindow.webContents.send('open-file', fileArg);
      }
    }
  });
}

function findFileArg(args: string[]): string | null {
  for (let i = 1; i < args.length; i++) {
    const arg = args[i];
    if (arg && !arg.startsWith('--') && !arg.startsWith('-')) {
      try {
        const fullPath = path.resolve(arg);
        if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
          const ext = path.extname(fullPath).toLowerCase();
          if (SUPPORTED_EXTENSIONS.includes(ext) || fullPath.toLowerCase().endsWith('.fb2.zip')) {
            return fullPath;
          }
        }
      } catch {
        // ignore
      }
    }
  }
  return null;
}

function getInitialBackgroundColor(theme: string, autoTheme: boolean): string {
  if (theme === 'night') return '#000000';
  if (theme === 'dark') return '#0b1120';
  if (theme === 'sepia') return '#f7f1e3';
  if (autoTheme && nativeTheme.shouldUseDarkColors) return '#0b1120';
  return '#ffffff';
}

async function createWindow(): Promise<void> {
  initDatabase();

  // Populate starter classics before rendering initial library view
  try {
    const existing = getBooks();
    if (existing.length === 0) {
      await seedSampleBooks();
    }
  } catch (err) {
    console.warn('Error checking/seeding sample books:', err);
  }

  const settings = getSettings();
  const bounds = settings.windowBounds;
  const bg = getInitialBackgroundColor(settings.reader.theme, settings.reader.autoTheme);

  // Preload script resolution
  const preloadPath = path.join(__dirname, '../preload/index.mjs');
  const fallbackPreload = path.join(__dirname, '../preload/preload.js');
  const actualPreload = fs.existsSync(preloadPath) ? preloadPath : fallbackPreload;

  mainWindow = new BrowserWindow({
    x: bounds?.x,
    y: bounds?.y,
    width: bounds?.width || 1200,
    height: bounds?.height || 800,
    minWidth: 800,
    minHeight: 600,
    title: 'PageTurn',
    show: false,
    backgroundColor: bg,
    webPreferences: {
      preload: actualPreload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
    },
  });

  registerIpcHandlers(() => mainWindow);

  // Debounced window bounds persistence
  let resizeTimeout: NodeJS.Timeout | null = null;
  const saveBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isFullScreen()) return;
    if (resizeTimeout) clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const b = mainWindow.getBounds();
      setSettings({ windowBounds: b });
    }, 500);
  };

  mainWindow.on('resize', saveBounds);
  mainWindow.on('move', saveBounds);

  // Native Menu
  buildAppMenu();

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    if (pendingFilePath) {
      mainWindow?.webContents.send('open-file', pendingFilePath);
      pendingFilePath = null;
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    // mainWindow.webContents.openDevTools();
  } else {
    mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: file: pageturn-media:; font-src 'self' data:; connect-src 'self' https:; frame-src blob: data:; object-src 'none'; base-uri 'self';",
          ],
        },
      });
    });
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }
}

function buildAppMenu(): void {
  const isMac = process.platform === 'darwin';

  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Open Book...',
          accelerator: 'CmdOrCtrl+O',
          click: () => {
            mainWindow?.webContents.send('menu:open-file');
          },
        },
        {
          label: 'Scan Folder...',
          click: () => {
            mainWindow?.webContents.send('menu:scan-folder');
          },
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About PageTurn',
          click: () => {
            const { dialog } = require('electron');
            dialog.showMessageBox(mainWindow!, {
              type: 'info',
              title: 'About PageTurn',
              message: 'PageTurn v1.0.0',
              detail: 'A cross-platform e-book reader supporting EPUB, PDF, Kindle formats, Comics, and more.',
            });
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// macOS open-file event
app.on('open-file', (event, filePath) => {
  event.preventDefault();
  if (mainWindow && mainWindow.webContents) {
    mainWindow.webContents.send('open-file', filePath);
  } else {
    pendingFilePath = filePath;
  }
});

function registerMediaProtocol(): void {
  const mimeTypes: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.bmp': 'image/bmp',
    '.svg': 'image/svg+xml',
  };

  protocol.handle('pageturn-media', async (request) => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== 'cover') {
        return new Response('Not found', { status: 404 });
      }
      const filename = path.basename(decodeURIComponent(url.pathname));
      if (!filename || filename === '.' || filename === '..') {
        return new Response('Bad request', { status: 400 });
      }
      const coversRoot = path.resolve(getCoversDir());
      const resolved = path.resolve(coversRoot, filename);
      if (!resolved.startsWith(coversRoot + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }
      const data = await fsp.readFile(resolved);
      const ext = path.extname(filename).toLowerCase();
      return new Response(data, {
        status: 200,
        headers: { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

// App lifecycle
app.whenReady().then(async () => {
  registerMediaProtocol();

  // Check CLI arguments for files passed on start
  const initialFile = findFileArg(process.argv);
  if (initialFile) {
    pendingFilePath = initialFile;
  }

  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  closeDatabase();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
