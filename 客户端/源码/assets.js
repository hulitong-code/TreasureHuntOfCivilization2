// IPC can return a view into a larger backing buffer. Only pass this GLB to the parser.
export async function readModel(file) {
  if (window.client) {
    const data = await window.client.model(file);
    if (data instanceof ArrayBuffer) return data;
    if (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) return data.buffer;
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  }
  const original=document.documentElement.dataset.models==='4k';
  const url=(original?'assets/4k/':'assets/')+file;
  const response=await fetch(url);
  if (!response.ok) throw new Error('Model unavailable: ' + file);
  return response.arrayBuffer();
}
