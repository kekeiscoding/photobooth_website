import { App } from '@capacitor/app';
import { Camera, CameraDirection } from '@capacitor/camera';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';

const origin = 'https://click-and-keep.vercel.app';
const key = 'click-and-keep-session-v1';
const exportDirectory = 'click-keep-exports';
let token;

async function clearExports() {
  try {
    const { files } = await Filesystem.readdir({ path: exportDirectory, directory: Directory.Cache });
    await Promise.all(files.filter(file => file.type === 'file')
      .map(file => Filesystem.deleteFile({ path: exportDirectory + '/' + file.name, directory: Directory.Cache })));
  } catch {
    // A first launch has no exported files.
  }
}

function base64FromBlob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1]);
    reader.onerror = () => reject(new Error('Could not prepare the file to share.'));
    reader.readAsDataURL(blob);
  });
}

export const platform = {
  native: true,
  async initialize(onBack) {
    document.documentElement.dataset.platform = 'native';
    try {
      const saved = await SecureStorage.get(key, false, false);
      if (typeof saved === 'string' && /^[a-f0-9]{64}$/.test(saved)) token = saved;
    } catch {
      // The user can still sign in if native storage is unavailable.
    }
    void App.addListener('backButton', onBack).catch(() => {});
    void clearExports();
  },
  request(path, options = {}) {
    const headers = new Headers(options.headers);
    if (token) headers.set('Authorization', 'Bearer ' + token);
    return fetch(origin + '/api/' + path, { ...options, headers, credentials: 'omit' });
  },
  async rememberSession(nextToken) {
    if (!/^[a-f0-9]{64}$/.test(nextToken)) throw new Error('Could not start the app session.');
    token = nextToken;
    try { await SecureStorage.set(key, token, false); } catch { /* Keep this session in memory. */ }
  },
  async forgetSession() {
    token = undefined;
    try { await SecureStorage.remove(key, false); } catch { /* No local session to clear. */ }
    void clearExports();
  },
  async capture() {
    const photo = await Camera.takePhoto({
      quality: 90,
      cameraDirection: CameraDirection.Front,
      targetWidth: 1280,
      targetHeight: 1280,
    });
    if (!photo.webPath) throw new Error('The camera did not return a photo.');
    return photo.webPath;
  },
  async share(blob, name) {
    const data = await base64FromBlob(blob);
    const path = exportDirectory + '/' + name.replaceAll(/[^a-zA-Z0-9._-]/g, '_');
    const { uri } = await Filesystem.writeFile({ path, data, directory: Directory.Cache, recursive: true });
    await Share.share({ title: name, files: [uri], dialogTitle: 'Save or share' });
  },
  exit() {
    void App.exitApp();
  },
};
