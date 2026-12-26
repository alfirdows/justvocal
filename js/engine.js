// JustVocal — talks to the AI worker. One worker, one task at a time.
let worker = null, seq = 0;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./engine.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const m = e.data, p = pending.get(m.id);
      if (!p) return;
      if (m.type === 'done') { pending.delete(m.id); p.resolve(m.res); }
      else if (m.type === 'error') { pending.delete(m.id); p.reject(new Error(m.message)); }
      else p.on && p.on(m);
    };
    worker.onerror = (e) => {
      for (const p of pending.values()) p.reject(new Error(e.message || 'The AI engine stopped.'));
      pending.clear();
      worker = null;
    };
  }
  return worker;
}

let chain = Promise.resolve();
export function run(task, args, on, transfer = []) {
  const job = () => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject, on });
    getWorker().postMessage({ id, task, args }, transfer);
  });
  const p = chain.then(job, job);
  chain = p.catch(() => {});
  return p;
}

export function stop() {
  if (worker) { worker.terminate(); worker = null; }
  for (const p of pending.values()) p.reject(new Error('Stopped'));
  pending.clear();
  chain = Promise.resolve();
}

// Closes the worker once its work is finished, which gives all its memory back to the device.
export async function release() {
  await chain;
  if (worker && !pending.size) { worker.terminate(); worker = null; }
}
