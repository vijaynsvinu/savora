// The address phones use on the shop's Wi-Fi (decisions 141, 178).
import { createSocket } from 'node:dgram';
import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';

type TInterfaces = NodeJS.Dict<NetworkInterfaceInfo[]>;

/** Finds this computer's Wi-Fi address, or null when it has none. */
export type TAddressDetector = () => Promise<string | null>;

// Adapters that lead to virtual machines, containers or a VPN, never to the shop's phones
const VIRTUAL_NAME =
  /vethernet|virtual|hyper-v|wsl|docker|veth|^br-|vmware|vmnet|vpn|^tun|^tap|tailscale|zerotier/i;

const PRIVATE_RANGES = [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./];

function getRank(address: string): number {
  return PRIVATE_RANGES.findIndex((range) => range.test(address));
}

/**
 * The address of the default route when it is a real adapter's private address, else the best
 * private address of a real adapter.
 */
export function chooseLanAddress(
  routeAddress: string | null,
  interfaces: TInterfaces,
): string | null {
  const addresses = Object.entries(interfaces)
    .filter(([name]) => !VIRTUAL_NAME.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((item) => item.family === 'IPv4' && !item.internal)
    .map((item) => item.address)
    .filter((address) => getRank(address) >= 0);

  if (routeAddress && addresses.includes(routeAddress)) return routeAddress;

  return addresses.sort((a, b) => getRank(a) - getRank(b))[0] ?? null;
}

// Connecting a UDP socket sends nothing: it only asks the system which address it would send from
function readRouteAddress(): Promise<string | null> {
  return new Promise((resolve) => {
    const socket = createSocket('udp4');
    const finish = (address: string | null) => {
      socket.close();
      resolve(address);
    };

    socket.once('error', () => finish(null));
    // 192.0.2.1 is reserved for documentation, so no real computer is named
    socket.connect(9, '192.0.2.1', () => finish(socket.address().address));
  });
}

export const detectLanAddress: TAddressDetector = async () =>
  chooseLanAddress(await readRouteAddress(), networkInterfaces());

const LOCAL_HOST =
  /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[^.[]+|[^.]+\.local)$/i;

/**
 * The host of the address someone is using, when another device could use it too: a private address
 * or a plain computer name. Not the computer itself, and not a public name such as the tunnel's.
 */
export function getLocalHostname(origin: string): string | null {
  try {
    const { hostname } = new URL(origin);

    return LOCAL_HOST.test(hostname) && hostname !== 'localhost'
      ? hostname
      : null;
  } catch {
    return null;
  }
}

interface ILocalUrlInput {
  /** The `network.localUrl` setting, when someone typed one. */
  setting: string | null;
  detected: string | null;
  /** Where the request came to, such as `https://192.168.1.20:3443`. */
  requestOrigin: string;
  httpsPort: number;
}

function getSettingHostname(setting: string | null): string | null {
  if (!setting) return null;

  try {
    return new URL(setting).hostname || null;
  } catch {
    return null;
  }
}

/** Always https on the server's own port: a typed `http://…:3000` keeps only its host. */
export function chooseLocalUrl({
  setting,
  detected,
  requestOrigin,
  httpsPort,
}: ILocalUrlInput): string | null {
  const hostname =
    getSettingHostname(setting) ?? detected ?? getLocalHostname(requestOrigin);

  return hostname ? `https://${hostname}:${httpsPort}` : null;
}
