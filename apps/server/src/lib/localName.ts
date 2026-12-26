// Answers for `savora.local` on the shop's Wi-Fi (mDNS), so a phone can find the server by name
// when the internet is down and its saved address is old (decisions 141, 151, 179).
import type { RemoteInfo } from 'node:dgram';

import createMulticastDns, {
  type IMulticastDns,
  type IQuery,
  type IRecord,
  type IResponse,
} from 'multicast-dns';

import { isPrivateAddress, type TAddressDetector } from './localAddress';
import { logger } from './logger';

export const LOCAL_NAME = 'savora.local';
export const SERVICE_TYPE = '_savora._tcp.local';
const SERVICE_LIST = '_services._dns-sd._udp.local';

const MDNS_PORT = 5353;
const HOST_TTL = 120;
const SERVICE_TTL = 4500;
/** For a sender that only asks once, which must not remember the answer for long. */
const DIRECT_TTL = 10;
const CHECK_MS = 30_000;
const GOODBYE_MS = 500;

export interface IAnnounced {
  serverId: string;
  httpsPort: number;
}

/** Every record this server owns, at this address. */
function getRecords({ serverId, httpsPort }: IAnnounced, address: string) {
  // The end of the id: the start of a UUID v7 is the time, which two boxes can share
  const short = serverId.replace(/-/g, '').slice(-8);
  const host = `savora-${short}.local`;
  const instance = `savora-${short}.${SERVICE_TYPE}`;
  const a = (name: string, flush: boolean): IRecord => ({
    name,
    type: 'A',
    ttl: HOST_TTL,
    flush,
    data: address,
  });

  return {
    // Shared, as two shops' boxes on one network both answer it
    shared: a(LOCAL_NAME, false),
    host: a(host, true),
    list: {
      name: SERVICE_LIST,
      type: 'PTR',
      ttl: SERVICE_TTL,
      data: SERVICE_TYPE,
    } as IRecord,
    pointer: {
      name: SERVICE_TYPE,
      type: 'PTR',
      ttl: SERVICE_TTL,
      data: instance,
    } as IRecord,
    service: {
      name: instance,
      type: 'SRV',
      ttl: HOST_TTL,
      flush: true,
      data: { port: httpsPort, target: host },
    } as IRecord,
    text: {
      name: instance,
      type: 'TXT',
      ttl: SERVICE_TTL,
      flush: true,
      data: [`id=${serverId}`],
    } as IRecord,
  };
}

/** The answer to a question for one of our names, or null when it asks for something else. */
export function answerQuery(
  query: IQuery,
  announced: IAnnounced,
  address: string,
): IResponse | null {
  const records = getRecords(announced, address);
  const answers = new Set<IRecord>();
  const additionals = new Set<IRecord>();

  for (const question of query.questions) {
    const name = question.name.toLowerCase();

    for (const record of Object.values(records)) {
      const isAsked =
        record.name === name &&
        (question.type === record.type || question.type === 'ANY');

      if (!isAsked) continue;

      answers.add(record);
      // Sent along, so the asker need not come back for them
      if (record === records.pointer) {
        additionals.add(records.service).add(records.text).add(records.host);
      }
      if (record === records.service) additionals.add(records.host);
    }
  }

  if (answers.size === 0) return null;

  return {
    answers: [...answers],
    additionals: [...additionals].filter((record) => !answers.has(record)),
  };
}

// A query from port 5353 is answered to everyone. Any other sender asked once and waits on its own
// port, and needs its question and id back
function reply(
  mdns: IMulticastDns,
  query: IQuery,
  from: RemoteInfo,
  answer: IResponse,
): void {
  if (from.port === MDNS_PORT) {
    mdns.respond(answer);

    return;
  }

  const brief = (record: IRecord) => ({
    ...record,
    ttl: DIRECT_TTL,
    flush: false,
  });

  mdns.respond(
    {
      id: query.id,
      questions: query.questions,
      answers: answer.answers.map(brief),
      additionals: answer.additionals?.map(brief),
    },
    from,
  );
}

function isOnLink(address: string): boolean {
  return isPrivateAddress(address) || /^(127\.|169\.254\.)/.test(address);
}

interface ILocalNameOptions extends IAnnounced {
  detectAddress: TAddressDetector;
  /** Tests use a port of their own on this computer, without multicast. */
  network?: { port: number; ip: string; multicast: false };
  checkMs?: number;
}

/**
 * Starts answering, and returns the function that says goodbye and stops. Nothing here may stop the
 * server: a network that fails is logged and tried again, and a changed address reopens the socket.
 */
export function startLocalName({
  detectAddress,
  network,
  checkMs = CHECK_MS,
  ...announced
}: ILocalNameOptions): () => Promise<void> {
  let open: { mdns: IMulticastDns; address: string } | null = null;
  let isStopped = false;
  let isChecking = false;
  let hasFailed = false;

  function close(mdns: IMulticastDns): void {
    try {
      mdns.destroy();
    } catch {
      // The socket was already closed
    }
  }

  // Said once until it works again, not on every retry
  function fail(mdns: IMulticastDns | null, error: unknown): void {
    if (!hasFailed) {
      logger.error(`Could not answer as ${LOCAL_NAME}. Trying again.`, error);
    }

    hasFailed = true;
    if (mdns && open?.mdns === mdns) {
      open = null;
      close(mdns);
    }
  }

  async function respond(
    mdns: IMulticastDns,
    query: IQuery,
    from: RemoteInfo,
  ): Promise<void> {
    try {
      if (!isOnLink(from.address)) return;
      // Most questions on a network are for other names, so look before asking for the address
      if (!answerQuery(query, announced, '0.0.0.0')) return;

      const address = await detectAddress();

      if (!address || open?.mdns !== mdns) return;

      const answer = answerQuery(query, announced, address);

      if (answer) reply(mdns, query, from, answer);
    } catch {
      // Anyone on the Wi-Fi can send a question, so a bad one is not worth a log line each
    }
  }

  function start(address: string): void {
    const mdns = createMulticastDns(
      network
        ? { ...network, bind: '127.0.0.1' }
        : // Listens on every address and speaks only through the Wi-Fi adapter
          { bind: '0.0.0.0', interface: address },
    );

    open = { mdns, address };
    mdns.on('error', (error) => fail(mdns, error));
    // Packets that can't be read, and a membership already held
    mdns.on('warning', () => {});
    mdns.on('query', (query, from) => void respond(mdns, query, from));
    mdns.on('ready', () => {
      if (open?.mdns !== mdns) return;

      hasFailed = false;
      logger.info(`Answering as ${LOCAL_NAME} (${address})`);
      mdns.respond({
        answers: Object.values(getRecords(announced, address)),
      });
    });
  }

  async function check(): Promise<void> {
    if (isChecking) return;
    isChecking = true;

    try {
      const address = await detectAddress();

      if (isStopped || address === open?.address) return;

      if (open) close(open.mdns);
      open = null;
      if (address) start(address);
    } catch (error) {
      fail(open?.mdns ?? null, error);
    } finally {
      isChecking = false;
    }
  }

  const timer = setInterval(() => void check(), checkMs);
  timer.unref();
  void check();

  return async () => {
    isStopped = true;
    clearInterval(timer);

    const last = open;
    open = null;
    if (!last) return;

    // Never rejects and never takes long: the database is closed after this
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(limit);
        close(last.mdns);
        resolve();
      };
      const limit = setTimeout(done, GOODBYE_MS);

      try {
        const records = Object.values(getRecords(announced, last.address));

        last.mdns.respond(
          { answers: records.map((record) => ({ ...record, ttl: 0 })) },
          done,
        );
      } catch {
        done();
      }
    });
  };
}
