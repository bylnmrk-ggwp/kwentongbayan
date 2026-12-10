// One worker per PC. A second one would take over the reel the first is making, or render two at once on one GPU.
// Holding a local port is the lock: Windows frees it the moment the process ends, so a crash never leaves it stuck.
import { createServer } from 'node:net';

export const WORKER_PORT = 47493;

export function singleInstance(port = WORKER_PORT) {
  return new Promise((resolve, reject) => {
    const server = createServer(socket => socket.destroy());
    server.once('error', e => reject(e.code === 'EADDRINUSE'
      ? new Error('another worker is already running on this PC (stop the KwentongBayanWorker task first)') : e));
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => resolve(server));
  });
}
