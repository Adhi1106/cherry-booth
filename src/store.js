// Everything here stays in this browser's IndexedDB. Nothing is uploaded.
let opening = null;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('cherry-booth', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('session');
      request.result.createObjectStore('strips', { keyPath: 'id', autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

async function run(store, mode, action) {
  const database = await open();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(store, mode);
    const request = action(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const loadSession = () => run('session', 'readonly', store => store.get('current'));
export const saveSession = data => run('session', 'readwrite', store => store.put(data, 'current'));
export const listStrips = () => run('strips', 'readonly', store => store.getAll());
// Resolves with the record's id, which is generated when the record has none.
export const saveStrip = record => run('strips', 'readwrite', store => store.put(record));
export const deleteStrip = id => run('strips', 'readwrite', store => store.delete(id));
