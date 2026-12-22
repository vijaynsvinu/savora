// Run with: pnpm live:listen
// Connects to the running server like a counter or a kitchen screen would, with the sample counter's
// secret (or DEVICE_TOKEN=<secret> for another approved device), and prints what it hears: who is
// connected, and every live event. Stop it with Ctrl+C.
import { io } from 'socket.io-client';

import { SAMPLE } from './seedDevData';

const url = process.env.SERVER_URL ?? 'http://localhost:3000';

// A live connection needs an approved device. The sample counter from `pnpm db:seed` is one, so what
// this prints under "Connected now" is that device's name and kind, not the ones typed here.
const socket = io(url, {
  auth: { deviceToken: process.env.DEVICE_TOKEN ?? SAMPLE.device.secret },
});

socket.on('connect', () => {
  console.info(`Connected to ${url} with an approved device.`);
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
