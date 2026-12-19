import api from '../services/api.js';

// Downloads a protected file (PDF). A normal <a href> cannot send the login token, so the file is
// fetched with the token, turned into a temporary browser URL, and saved.
export async function downloadFile(url, fallbackName) {
  try {
    const res = await api.get(url, { responseType: 'blob' });
    const m = /filename="?([^";]+)"?/i.exec(res.headers['content-disposition'] || '');
    const blobUrl = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = m ? m[1] : fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
  } catch (err) {
    // With responseType "blob" even error messages arrive as a blob - turn it back into JSON so errMsg() works.
    if (err.response?.data instanceof Blob) {
      try { err.response.data = JSON.parse(await err.response.data.text()); } catch { /* keep generic message */ }
    }
    throw err;
  }
}
