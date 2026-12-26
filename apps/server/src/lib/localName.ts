// Answers for `savora.local` on the shop's Wi-Fi (mDNS), so a phone can find the server by name
// when the internet is down and its saved address is old (decisions 141, 151, 179).
import { createSocket, type RemoteInfo, type Socket } from 'node:dgram';

import createMulticastDns, {
  type IMulticastDns,
  type IQuery,
  type IQuestion,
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
const CHECK_MS = 10_000;
// An adapter that drops and returns can lose the group without the address changing
const REOPEN_MS = 5 * 60_000;
/** More than any real asker sends, so a reply stays small. */
const MAX_QUESTIONS = 8;
const MAX_PACKET_QUESTIONS = 64;
// The largest mDNS message (RFC 6762, section 17)
const MAX_PACKET_BYTES = 9000;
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

/** The questions we answer, as a reply repeats them. */
function getOwnQuestions(query: IQuery, announced: IAnnounced): IQuestion[] {
  return query.questions
    .filter((question) =>
      answerQuery({ questions: [question] }, announced, '0.0.0.0'),
    )
    .slice(0, MAX_QUESTIONS)
    .map(({ name, type }) => ({ name, type, class: 'IN' }));
}

// A query from port 5353 is answered to everyone. Any other sender asked once and waits on its own
// port, and needs its question and id back
function reply(
  mdns: IMulticastDns,
  query: IQuery,
  from: RemoteInfo,
  answer: IResponse,
  questions: IQuestion[],
  done: (error?: Error | null) => void,
): void {
  if (from.port === MDNS_PORT) {
    mdns.respond(answer, done);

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
      questions,
      answers: answer.answers.map(brief),
      additionals: answer.additionals?.map(brief),
    },
    from,
    done,
  );
}

/**
 * A sender on the local network that a reply can reach. Nothing can be sent to port 0, and trying
 * would stop the server from inside the library.
 */
export function isAnswerable({ address, port }: RemoteInfo): boolean {
  const isOnLink =
    isPrivateAddress(address) || /^(127\.|169\.254\.)/.test(address);

  return port > 0 && isOnLink;
}

/**
 * The datagram with only its questions left, or null when it is not a question. `dns-packet` can be
 * made to use gigabytes by one small packet with a broken record in it, which would kill the server,
 * so it is never given a record to read. We only answer questions anyway.
 */
export function keepQuestions(message: Buffer): Buffer | null {
  if (message.length < 12 || message.length > MAX_PACKET_BYTES) return null;

  const isResponse = (message.readUInt16BE(2) & 0x8000) !== 0;

  if (isResponse || message.readUInt16BE(4) > MAX_PACKET_QUESTIONS) return null;

  const copy = Buffer.from(message);
  // The counts of answers, authorities and additionals
  copy.fill(0, 6, 12);

  return copy;
}

// The library reads every datagram itself, so its reader is put behind ours
function guard(socket: Socket): void {
  const readers = socket.listeners('message') as ((
    message: Buffer,
    from: RemoteInfo,
  ) => void)[];

  // If an update of the library changes this, better silent than unguarded
  if (readers.length === 0) throw new Error('No mDNS reader to guard.');

  socket.removeAllListeners('message');
  socket.on('message', (message: Buffer, from: RemoteInfo) => {
    const questions = keepQuestions(message);

    if (questions) readers.forEach((read) => read(questions, from));
  });
}

interface ILocalNameOptions extends IAnnounced {
  detectAddress: TAddressDetector;
  /** Tests use a port of their own on this computer, without multicast. */
  network?: { port: number; ip: string; multicast: false };
  checkMs?: number;
  reopenMs?: number;
}

/**
 * Starts answering, and returns the function that says goodbye and stops. Nothing here may stop the
 * server: a network that fails is logged and tried again, and a changed address reopens the socket.
 */
export function startLocalName({
  detectAddress,
  network,
  checkMs = CHECK_MS,
  reopenMs = REOPEN_MS,
  ...announced
}: ILocalNameOptions): () => Promise<void> {
  let open: { mdns: IMulticastDns; address: string; since: number } | null =
    null;
  let isStopped = false;
  let isChecking = false;
  let hasFailed = false;
  let lastAddress: string | null = null;

  function close(mdns: IMulticastDns): void {
    try {
      mdns.destroy();
    } catch {
      // The socket was already closed
    }
  }

  // Said once until it works again, not on every retry
  function report(error: unknown): void {
    if (!hasFailed) {
      logger.error(`Could not answer as ${LOCAL_NAME}. Trying again.`, error);
    }

    hasFailed = true;
  }

  /** Drops a socket that can't be used, so the next check opens another. */
  function fail(mdns: IMulticastDns | null, error: unknown): void {
    report(error);

    if (mdns && open?.mdns === mdns) {
      open = null;
      close(mdns);
    }
  }

  const sent = (error?: Error | null) => {
    if (error) report(error);
  };

  // Nothing is looked up here, so a flood of questions costs no more than reading them
  function respond(mdns: IMulticastDns, query: IQuery, from: RemoteInfo): void {
    try {
      // Nothing can be sent to port 0, and trying would stop the server from inside the library
      if (open?.mdns !== mdns || !isAnswerable(from)) return;

      const questions = getOwnQuestions(query, announced);
      const answer = answerQuery({ questions }, announced, open.address);

      if (answer) reply(mdns, query, from, answer, questions, sent);
    } catch {
      // Anyone on the Wi-Fi can send a question, so a bad one is not worth a log line each
    }
  }

  function start(address: string): void {
    const socket = createSocket({ type: 'udp4', reuseAddr: true });
    const mdns = createMulticastDns({
      socket,
      ...(network
        ? { ...network, bind: '127.0.0.1' }
        : // Listens on every address and speaks only through the Wi-Fi adapter
          { bind: '0.0.0.0', interface: address }),
    });
    // Before anything can arrive: the socket is not bound yet
    guard(socket);
    let isDeaf = false;

    open = { mdns, address, since: Date.now() };
    mdns.on('error', (error) => fail(mdns, error));
    // A packet that can't be read is nothing to report. A group that can't be joined is
    mdns.on('warning', (error) => {
      if (!('syscall' in error) || error.syscall !== 'addMembership') return;

      isDeaf = true;
      report(error);
    });
    mdns.on('query', (query, from) => respond(mdns, query, from));
    mdns.on('ready', () => {
      if (open?.mdns !== mdns) return;

      const isNews = lastAddress !== address || hasFailed;

      if (!isDeaf) {
        hasFailed = false;
        if (isNews) logger.info(`Answering as ${LOCAL_NAME} (${address})`);
      }

      // Others must forget an address this computer no longer has
      if (lastAddress && lastAddress !== address) {
        const old = getRecords(announced, lastAddress);

        mdns.respond(
          { answers: [old.shared, old.host].map((r) => ({ ...r, ttl: 0 })) },
          sent,
        );
      }

      lastAddress = address;
      mdns.respond(
        { answers: Object.values(getRecords(announced, address)) },
        sent,
      );
    });
  }

  async function check(): Promise<void> {
    if (isChecking) return;
    isChecking = true;

    try {
      const address = await detectAddress();

      if (isStopped) return;
      if (open?.address === address && Date.now() - open.since < reopenMs) {
        return;
      }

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
