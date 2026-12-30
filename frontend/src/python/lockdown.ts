/**
 * Pythondan `import js` bilan worker'ning hamma narsasi ko'rinadi. O'quvchi (yoki u ko'chirib qo'ygan) kod shu orqali
 * brauzerdagi cookie bilan serverga so'rov yubora olardi: bitta brauzerda o'qituvchi kirgan bo'lsa, uning nomidan.
 * Shuning uchun tarmoq, xotira va boshqa oynalar bilan aloqa Python kodi ishlashidan oldin butunlay o'chiriladi.
 * Ikkinchi to'siq: worker faylining o'z Content-Security-Policy sarlavhasi (README, "Sarlavhalar").
 */

/** Pyodide'ga ular kerak emas, shuning uchun yuklanishidan oldin o'chadi: hech qayerda nusxasi qolmaydi. */
const GLOBALS = [
  'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'RTCPeerConnection', 'fetchLater',
  'Worker', 'SharedWorker', 'BroadcastChannel', 'indexedDB', 'caches', 'cookieStore', 'Notification', 'FontFace', 'fonts',
  'webkitRequestFileSystem', 'webkitRequestFileSystemSync', 'webkitResolveLocalFileSystemURL', 'webkitResolveLocalFileSystemSyncURL',
];
/** `locks`: sessiyani yangilash shu qulf bilan navbatga turadi (api/session.ts), uni band qilib qo'yib bo'lmasin. */
const NAVIGATOR = ['locks', 'storage', 'serviceWorker', 'sendBeacon', 'usb', 'hid', 'serial', 'credentials'];

/** Prototiplardan ham o'chiradi: aks holda `Object.getPrototypeOf(self)` orqali topib olish mumkin. */
export function remove(target: object, name: string): void {
  for (let owner: object | null = target; owner; owner = Reflect.getPrototypeOf(owner)) {
    if (Object.hasOwn(owner, name) && !Reflect.deleteProperty(owner, name)) {
      Reflect.defineProperty(owner, name, { value: undefined, writable: false });
    }
  }
  Reflect.defineProperty(target, name, { value: undefined, writable: false, configurable: false });
}

export interface Scope {
  fetch: typeof fetch;
  navigator: object;
  location: { href: string };
}

/**
 * @param files Python fayllari turgan papka, faqat shundan yuklash mumkin
 * @returns Python yuklangach chaqiriladi: shundan keyin `fetch` ham yo'q, undan olib qolingan nusxa ham ishlamaydi
 */
export function lockDown(scope: Scope, files: string): () => void {
  const original = scope.fetch.bind(scope);
  let loading = true;
  const guarded: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, scope.location.href).href;
    if (!loading || !url.startsWith(files)) throw new TypeError('Tarmoq yopiq');
    return original(url, { ...(init?.integrity && { integrity: init.integrity }) });
  };
  for (let owner: object | null = scope; owner; owner = Reflect.getPrototypeOf(owner)) Reflect.deleteProperty(owner, 'fetch');
  Reflect.defineProperty(scope, 'fetch', { value: guarded, writable: true, configurable: true });
  GLOBALS.forEach(name => remove(scope, name));
  NAVIGATOR.forEach(name => remove(scope.navigator, name));
  return () => {
    loading = false;
    remove(scope, 'fetch');
    remove(scope, 'importScripts'); // Pyodide worker turini shundan aniqlaydi
  };
}
