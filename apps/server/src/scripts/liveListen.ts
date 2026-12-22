// Run with: pnpm live:listen [kind] [name]
// Connects to the running server like a counter or a kitchen screen would, and prints
// what it hears: who is connected, and every live event. Stop it with Ctrl+C.
import { io } from 'socket.io-client';

import { SAMPLE } from './seedDevData';

const [kind = 'counter', name = `Listener (${kind})`] = process.argv.slice(2);
const url = process.env.SERVER_URL ?? 'http://localhost:3000';

const socket = io(url, {
  auth: { branchId: SAMPLE.branchId, kind, name },
});

socket.on('connect', () => {
  console.info(`Connected to ${url} as "${name}" (${kind}).`);
});
socket.on('connect_error', (error) => {
  console.error(`Could not connect: ${error.message}`);
});
socket.on('presence', (clients: { name: string; kind: string }[]) => {
  console.info(
    `Connected now (${clients.length}): ${clients.map((client) => `${client.name} [${client.kind}]`).join(', ')}`,
  );
});
socket.on('event', (event: { seq: number; type: string }) => {
  console.info(`Event ${event.seq}: ${event.type}`, event);
});
