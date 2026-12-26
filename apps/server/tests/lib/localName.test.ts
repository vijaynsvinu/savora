import { createSocket, type RemoteInfo, type Socket } from 'node:dgram';
import createMulticastDns, {
  type IMulticastDns,
  type IRecord,
  type IResponse,
} from 'multicast-dns';
import { afterEach, describe, expect, it } from 'vitest';

import {
  answerQuery,
  isAnswerable,
  keepQuestions,
  LOCAL_NAME,
  SERVICE_TYPE,
  startLocalName,
} from '../../src/lib/localName';

const announced = {
  serverId: '0193f000-0000-7000-8000-00000000abcd',
  httpsPort: 3444,
};
const HOST = 'savora-0000abcd.local';
const INSTANCE = `savora-0000abcd.${SERVICE_TYPE}`;

function ask(name: string, type: string, address = '192.168.1.20') {
  return answerQuery({ questions: [{ name, type }] }, announced, address);
}

const names = (records: IRecord[] = []) =>
  records.map((record) => `${record.type} ${record.name}`);

describe('answerQuery', () => {
  it('gives the current address for savora.local, in any case', () => {
    const answer = ask('Savora.LOCAL', 'A');

    expect(answer?.answers).toEqual([
      {
        name: LOCAL_NAME,
        type: 'A',
        ttl: 120,
        // Two shops' boxes may both hold this name, so neither wipes the other
        flush: false,
        data: '192.168.1.20',
      },
    ]);
    expect(ask(LOCAL_NAME, 'ANY', '10.0.0.7')?.answers[0]?.data).toBe(
      '10.0.0.7',
    );
  });

  it('leads from the service to this box, with its id and port', () => {
    const answer = ask(SERVICE_TYPE, 'PTR');

    expect(answer?.answers[0]?.data).toBe(INSTANCE);
    expect(names(answer?.additionals)).toEqual([
      `SRV ${INSTANCE}`,
      `TXT ${INSTANCE}`,
      `A ${HOST}`,
    ]);
    expect(answer?.additionals?.[0]?.data).toEqual({
      port: 3444,
      target: HOST,
    });
    expect(answer?.additionals?.[1]?.data).toEqual([
      `id=${announced.serverId}`,
    ]);
    expect(names(ask(INSTANCE, 'SRV')?.additionals)).toEqual([`A ${HOST}`]);
    expect(ask(HOST, 'A')?.answers[0]?.data).toBe('192.168.1.20');
    expect(ask('_services._dns-sd._udp.local', 'PTR')?.answers[0]?.data).toBe(
      SERVICE_TYPE,
    );
  });

  it('says nothing about other names or record types', () => {
    expect(ask('printer.local', 'A')).toBeNull();
    expect(ask(LOCAL_NAME, 'AAAA')).toBeNull();
    expect(ask('_http._tcp.local', 'PTR')).toBeNull();
    expect(ask('savora.local.example.com', 'A')).toBeNull();
  });
});

describe('isAnswerable', () => {
  const from = (address: string, port: number) =>
    ({ address, port }) as RemoteInfo;

  it('takes a sender on the local network that a reply can reach', () => {
    expect(isAnswerable(from('192.168.1.30', 5353))).toBe(true);
    expect(isAnswerable(from('169.254.3.4', 40000))).toBe(true);
    // A reply to port 0 would throw where nothing can catch it
    expect(isAnswerable(from('192.168.1.30', 0))).toBe(false);
    expect(isAnswerable(from('8.8.8.8', 5353))).toBe(false);
  });
});

/**
 * 1,400 bytes that make dns-packet parse 196,605 records from the start of the packet: a TXT record
 * that claims to run past the end.
 */
function makeBadPacket(flags: string): Buffer {
  const packet = Buffer.alloc(1400);

  Buffer.from(`0000${flags}0000ffffffffffff000010000100000000ffff`, 'hex').copy(
    packet,
  );

  return packet;
}

describe('keepQuestions', () => {
  it('leaves no record for the library to read', () => {
    const kept = keepQuestions(makeBadPacket('1000'));

    // No questions were claimed, so nothing at all is left to read
    expect(kept?.subarray(4, 12)).toEqual(Buffer.alloc(8));
  });

  it('drops answers, short and huge datagrams and absurd counts', () => {
    const many = Buffer.alloc(12);
    many.writeUInt16BE(65, 4);

    expect(keepQuestions(makeBadPacket('8400'))).toBeNull();
    expect(keepQuestions(Buffer.alloc(11))).toBeNull();
    expect(keepQuestions(Buffer.alloc(9001))).toBeNull();
    expect(keepQuestions(many)).toBeNull();
  });
});

// Over this computer only: a build machine may have no multicast
describe('startLocalName', () => {
  let stop: (() => Promise<void>) | undefined;
  let client: IMulticastDns | undefined;
  let holder: Socket | undefined;

  afterEach(async () => {
    await stop?.();
    await new Promise<void>((resolve) =>
      client ? client.destroy(resolve) : resolve(),
    );
    holder?.close();
    stop = client = holder = undefined;
  });

  async function bind(port: number): Promise<Socket> {
    const socket = createSocket('udp4');
    await new Promise<void>((resolve) =>
      socket.bind(port, '127.0.0.1', resolve),
    );

    return socket;
  }

  async function findPort(): Promise<number> {
    const socket = await bind(0);
    const { port } = socket.address();
    await new Promise<void>((resolve) => socket.close(resolve));

    return port;
  }

  async function startClient(): Promise<IMulticastDns> {
    const mdns = createMulticastDns({
      port: await findPort(),
      ip: '127.0.0.1',
      bind: '127.0.0.1',
      multicast: false,
    });
    await new Promise<void>((resolve) => mdns.on('ready', resolve));

    return mdns;
  }

  /** Asks until answered, as the server may still be opening its socket. */
  function askServer(port: number, name = LOCAL_NAME): Promise<IResponse> {
    const to = { address: '127.0.0.1', port } as RemoteInfo;

    return new Promise((resolve) => {
      const timer = setInterval(() => client!.query(name, 'A', to), 50);
      client!.on('response', function listen(response: IResponse) {
        // The server's own announcement carries no question
        if (!response.questions?.length) return;

        clearInterval(timer);
        client!.removeListener('response', listen);
        resolve(response);
      });
    });
  }

  function serve(
    port: number,
    detectAddress: () => Promise<string | null>,
  ): () => Promise<void> {
    return startLocalName({
      ...announced,
      detectAddress,
      checkMs: 30,
      network: { port, ip: '127.0.0.1', multicast: false },
    });
  }

  it('answers a one-off asker directly, and follows a changed address', async () => {
    const port = await findPort();
    let address = '192.168.1.20';
    stop = serve(port, async () => address);
    client = await startClient();

    const first = await askServer(port);

    expect(first.answers[0]).toMatchObject({ data: '192.168.1.20', ttl: 10 });

    address = '192.168.1.57';
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect((await askServer(port)).answers[0]?.data).toBe('192.168.1.57');
  });

  it('repeats only its own names back to a one-off asker', async () => {
    const port = await findPort();
    stop = serve(port, async () => '192.168.1.20');
    client = await startClient();
    await askServer(port);
    const to = { address: '127.0.0.1', port } as RemoteInfo;
    const answered = new Promise<IResponse>((resolve) =>
      client!.on('response', (response: IResponse) => {
        if (response.questions?.length === 1) resolve(response);
      }),
    );

    client.send(
      {
        type: 'query',
        questions: [
          { name: 'printer.local', type: 'A' },
          { name: LOCAL_NAME, type: 'A' },
        ],
      },
      to,
    );

    expect((await answered).questions?.map((q) => q.name)).toEqual([
      LOCAL_NAME,
    ]);
  });

  // Without the guard this one datagram runs the process out of memory
  it('lives through a packet built to exhaust its memory', async () => {
    const port = await findPort();
    stop = serve(port, async () => '192.168.1.20');
    client = await startClient();
    await askServer(port);

    holder = await bind(0);
    for (const flags of ['1000', '0000', '8400']) {
      holder.send(makeBadPacket(flags), port, '127.0.0.1');
    }

    expect((await askServer(port)).answers).toHaveLength(1);
  });

  it('lives through a packet it cannot read', async () => {
    const port = await findPort();
    stop = serve(port, async () => '192.168.1.20');
    client = await startClient();
    await askServer(port);

    holder = await bind(0);
    holder.send(Buffer.from([1, 2, 3]), port, '127.0.0.1');

    expect((await askServer(port)).answers).toHaveLength(1);
  });

  it('tries again when the port cannot be used, and answers once it is free', async () => {
    const port = await findPort();
    holder = await bind(port);
    stop = serve(port, async () => '192.168.1.20');
    client = await startClient();
    await new Promise((resolve) => setTimeout(resolve, 100));

    await new Promise<void>((resolve) => holder!.close(resolve));
    holder = undefined;

    expect((await askServer(port)).answers).toHaveLength(1);
  });

  it('stops quickly, also when it never found an address', async () => {
    const started = Date.now();

    await serve(await findPort(), async () => null)();
    const port = await findPort();
    const running = serve(port, async () => '192.168.1.20');
    client = await startClient();
    await askServer(port);
    await running();

    expect(Date.now() - started).toBeLessThan(3_000);
  });
});
