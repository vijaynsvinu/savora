// The address phones use on the shop's Wi-Fi (decisions 141, 178).
import { createSocket } from 'node:dgram';
import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';

type TInterfaces = NodeJS.Dict<NetworkInterfaceInfo[]>;

/** Finds this computer's Wi-Fi address, or null when it has none. */
export type TAddressDetector = () => Promise<string | null>;

// Adapters that lead to virtual machines, containers or a VPN, never to the shop's phones
const VIRTUAL_NAME =
  /vethernet \((wsl|default switch|nat)|virtualbox|vboxnet|wsl|docker|podman|^cni|virbr|^veth\d|^veth[0-9a-f]{5,}|^br-|vmware|vmnet|vpn|wireguard|^wg|^u?tun|^tap|^ppp|tailscale|zerotier/i;

// Windows names a PC's own network card like this when Hyper-V shares it with virtual machines
const HYPER_V_NAME = /^vethernet/i;

const PRIVATE_RANGES = [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./];

function getRank(address: string): number {
  return PRIVATE_RANGES.findIndex((range) => range.test(address));
}

/** An address only the local network can reach. */
export function isPrivateAddress(address: string): boolean {
  return getRank(address) >= 0;
}

/**
 * The address of the default route when it is a real adapter's private address, else the best
 * private address of a real adapter. A Hyper-V adapter counts only as the route, or with nothing
 * else.
 */
export function chooseLanAddress(
  routeAddress: string | null,
  interfaces: TInterfaces,
): string | null {
  const found = Object.entries(interfaces)
    .filter(([name]) => !VIRTUAL_NAME.test(name))
    .flatMap(([name, list]) => (list ?? []).map((item) => ({ ...item, name })))
    .filter((item) => item.family === 'IPv4' && !item.internal)
    .filter((item) => getRank(item.address) >= 0);

  if (found.some((item) => item.address === routeAddress)) return routeAddress;

  const best = found.sort(
    (a, b) =>
      Number(HYPER_V_NAME.test(a.name)) - Number(HYPER_V_NAME.test(b.name)) ||
      getRank(a.address) - getRank(b.address),
  )[0];

  return best?.address ?? null;
}

/** The typed setting's address, when it is one of this computer's own. */
export function getTypedAddress(
  setting: string | null,
  interfaces: TInterfaces,
): string | null {
  const hostname = getSettingHostname(setting);
  const isOwn = Object.values(interfaces).some((list) =>
    list?.some((item) => item.address === hostname && !item.internal),
  );

  return isOwn ? hostname : null;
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
    // With no route the callback gets the error instead of the 'error' event
    socket.connect(9, '192.0.2.1', (error?: Error) =>
      finish(error ? null : socket.address().address),
    );
  });
}

export const detectLanAddress: TAddressDetector = async () =>
  chooseLanAddress(await readRouteAddress(), networkInterfaces());

/** The finder the settings ask for: none when `DETECT_LOCAL_ADDRESS` is off. */
export function chooseAddressDetector(enabled: boolean): TAddressDetector {
  return enabled ? detectLanAddress : async () => null;
}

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
    const { hostname } = new URL(setting);

    // The computer's own name for itself would point every phone at the phone
    return /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1?\])$/i.test(
      hostname,
    )
      ? null
      : hostname;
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
