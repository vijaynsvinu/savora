// Run with: pnpm live:listen
// Connects to the running server like a counter would, with the sample counter's secret (or
// DEVICE_TOKEN=<secret> for another approved device), and prints what it hears: who is connected,
// and every live event. A counter's live connection also needs someone signed in on it, so this
// signs the sample owner in with their PIN first (or STAFF_ID and PIN for someone else), and hears
// what that person may see. Stop it with Ctrl+C.
import { DEVICE_TOKEN_HEADER, type ISignInResponse } from '@savora/shared';
import { io } from 'socket.io-client';

import { SAMPLE } from './seedDevData';

const url = process.env.SERVER_URL ?? 'http://localhost:3000';
const deviceToken = process.env.DEVICE_TOKEN ?? SAMPLE.device.secret;

const signIn = await fetch(`${url}/api/v1/auth/pin`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    [DEVICE_TOKEN_HEADER]: deviceToken,
  },
  body: JSON.stringify({
    staffId: process.env.STAFF_ID ?? SAMPLE.owner.staffId,
    pin: process.env.PIN ?? SAMPLE.owner.pin,
  }),
});

if (!signIn.ok) {
  console.error(`Could not sign in on the device: ${signIn.status}`);
  process.exit(1);
}

const { token } = (await signIn.json()) as ISignInResponse;

// A live connection needs an approved device. The sample counter from `pnpm db:seed` is one, so what
// this prints under "Connected now" is that device's name and kind, not the ones typed here.
const socket = io(url, { auth: { deviceToken, token } });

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
