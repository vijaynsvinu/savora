import {
  DEVICE_TOKEN_HEADER,
  newId,
  type IPrinter,
  type IPrinterTestResult,
  type ISignInResponse,
  type IStation,
  type IStationList,
  type TPermission,
} from '@savora/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createBranch, createDevice, createStaff } from '../helpers/seed';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;
let owner: Record<string, string>;

async function signIn(
  permissions: TPermission[],
  branch = branchId,
): Promise<Record<string, string>> {
  const device = await createDevice(testDb.db, branch);
  const staff = await createStaff(testDb.db, { branchId: branch, permissions });
  const headers = {
    'Content-Type': 'application/json',
    [DEVICE_TOKEN_HEADER]: device.secret,
  };
  const response = await fetch(`${server.baseUrl}/api/v1/auth/pin`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ staffId: staff.id, pin: '1234' }),
  });
  const session = (await response.json()) as ISignInResponse;

  return { ...headers, Authorization: `Bearer ${session.token}` };
}

beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
  branchId = await createBranch(testDb.db);
  owner = await signIn(['settings.manage', 'kot.view']);
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

const call = (
  method: string,
  path: string,
  body?: unknown,
  headers = owner,
): Promise<Response> =>
  fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const readCode = async (response: Response): Promise<string> =>
  (await readErrorBody(response)).error.code;

function printer(changes: Partial<IPrinter> = {}): IPrinter {
  return {
    id: newId(),
    name: 'Kitchen printer',
    connection: 'network',
    address: '192.168.1.51:9100',
    paperWidth: 80,
    role: 'station',
    ...changes,
  };
}

async function addPrinter(changes: Partial<IPrinter> = {}): Promise<IPrinter> {
  const response = await call('POST', '/printers', printer(changes));

  expect(response.status, await response.clone().text()).toBe(201);

  return (await response.json()) as IPrinter;
}

function station(name: string, changes: Partial<IStation> = {}): IStation {
  return {
    id: newId(),
    name,
    printerId: null,
    backupPrinterId: null,
    ...changes,
  };
}

const getList = async (headers = owner): Promise<IStationList> =>
  (await (
    await call('GET', '/stations', undefined, headers)
  ).json()) as IStationList;

const getStations = async (headers = owner): Promise<IStation[]> =>
  (await getList(headers)).stations;

/** Saves with the version the branch has now, as a screen that has just read the list does. */
async function putStations(
  stations: IStation[],
  headers = owner,
): Promise<Response> {
  const { version } = await getList(headers);

  return call('PUT', '/stations', { version, stations }, headers);
}

async function saveStations(stations: IStation[]): Promise<IStation[]> {
  const response = await putStations(stations);

  expect(response.status, await response.clone().text()).toBe(200);

  return ((await response.json()) as IStationList).stations;
}

const getPrinters = async (headers = owner): Promise<IPrinter[]> =>
  (await (
    await call('GET', '/printers', undefined, headers)
  ).json()) as IPrinter[];

/** A dish cooked at a station. */
async function addDish(stationId: string): Promise<void> {
  const category = await testDb.db.category.create({
    data: { name: 'Tiffin' },
  });
  const taxRate = await testDb.db.taxRate.create({
    data: { name: 'GST', rateBp: 500 },
  });

  await testDb.db.menuItem.create({
    data: {
      categoryId: category.id,
      code: 'ID',
      name: 'Idli',
      foodType: 'veg',
      taxRateId: taxRate.id,
      stationId,
    },
  });
}

describe('printers', () => {
  it('are added, changed and removed, and a network address gets the usual port', async () => {
    const added = await addPrinter({ address: '192.168.1.51' });

    expect(added.address).toBe('192.168.1.51:9100');

    const changed = { ...added, paperWidth: 58 as const, name: 'Tandoor' };
    const response = await call('PUT', `/printers/${added.id}`, changed);

    expect(response.status).toBe(200);
    expect(await getPrinters()).toEqual([changed]);

    expect((await call('DELETE', `/printers/${added.id}`)).status).toBe(204);
    expect(await getPrinters()).toEqual([]);
  });

  it('refuse a USB address that is a path to some other file or share', async () => {
    for (const address of [
      '/var/lib/savora.db',
      '\\\\host\\share',
      '../lp0',
      '..',
      '.',
      'C:savora.db',
    ]) {
      const response = await call(
        'POST',
        '/printers',
        printer({ connection: 'usb', address }),
      );

      expect(response.status, address).toBe(400);
    }
    await addPrinter({ connection: 'usb', address: 'EPSON TM-T82' });
  });

  it('take a USB device as it is typed', async () => {
    const added = await addPrinter({
      connection: 'usb',
      address: '/dev/usb/lp0',
    });

    expect(added.address).toBe('/dev/usb/lp0');
  });

  it('refuse an address that is not on the shop network, a wrong width and a wrong kind', async () => {
    const wrong: Partial<IPrinter>[] = [
      { address: '8.8.8.8' },
      { address: '127.0.0.1:3002' },
      { address: 'printer.example.com' },
      { address: '192.168.1.51:0' },
      { address: '192.168.1.51:70000' },
      { address: '192.168.1.51:9100:1' },
      { paperWidth: 70 as 80 },
      { connection: 'bluetooth' as 'usb' },
    ];

    for (const change of wrong) {
      const response = await call('POST', '/printers', printer(change));

      expect(response.status, JSON.stringify(change)).toBe(400);
    }
    expect(await getPrinters()).toEqual([]);
  });

  it('answer the same when a new printer is sent twice, and refuse the id for another', async () => {
    const added = await addPrinter();
    const again = await call('POST', '/printers', added);
    const other = await call('POST', '/printers', { ...added, name: 'Other' });

    expect(again.status).toBe(201);
    expect(await readCode(other)).toBe('request.id_reused');
    expect(await getPrinters()).toEqual([added]);
    expect(
      await testDb.db.auditLog.count({ where: { action: 'printer.create' } }),
    ).toBe(1);
  });

  it('come back when a removed one is sent again', async () => {
    const added = await addPrinter();

    await call('DELETE', `/printers/${added.id}`);

    expect((await call('POST', '/printers', added)).status).toBe(201);
    expect(await getPrinters()).toEqual([added]);
  });

  it('answer 404 for one that is not there, and refuse a body with another id', async () => {
    const added = await addPrinter();
    const unknown = printer();

    expect((await call('PUT', `/printers/${unknown.id}`, unknown)).status).toBe(
      404,
    );
    expect((await call('DELETE', `/printers/${unknown.id}`)).status).toBe(404);
    expect(
      await readCode(await call('PUT', `/printers/${added.id}`, unknown)),
    ).toBe('request.id_reused');
  });

  it('are not removed while a station uses one, as its printer or its backup', async () => {
    const main = await addPrinter();
    const spare = await addPrinter({ name: 'Counter', role: 'counter' });

    await saveStations([
      station('Main kitchen', {
        printerId: main.id,
        backupPrinterId: spare.id,
      }),
    ]);

    for (const used of [main, spare]) {
      const response = await call('DELETE', `/printers/${used.id}`);

      expect(response.status).toBe(409);
      expect((await readErrorBody(response)).error).toMatchObject({
        code: 'printer.in_use',
        details: { stations: [{ name: 'Main kitchen' }] },
      });
    }
    expect(await getPrinters()).toHaveLength(2);
  });

  it('are never reported as working by the test print, which is not built yet', async () => {
    const added = await addPrinter();
    const result = (await (
      await call('POST', `/printers/${added.id}/test`)
    ).json()) as IPrinterTestResult;

    expect(result.ok).toBe(false);
    expect((await call('POST', `/printers/${newId()}/test`)).status).toBe(404);
  });
});

describe('stations', () => {
  it('are saved as a whole list, linked to a printer and a backup', async () => {
    const main = await addPrinter();
    const spare = await addPrinter({ name: 'Counter' });
    const first = station('Main kitchen', {
      printerId: main.id,
      backupPrinterId: spare.id,
    });
    const juice = station('Juice counter');

    expect(await saveStations([first, juice])).toEqual([first, juice]);
    expect(await saveStations([{ ...juice, name: 'Juice' }])).toEqual([
      { ...juice, name: 'Juice' },
    ]);
    expect(
      await testDb.db.station.findUniqueOrThrow({ where: { id: first.id } }),
    ).toMatchObject({
      deletedAt: expect.any(Date),
      printerId: null,
      backupPrinterId: null,
    });
  });

  it('are not removed while dishes are cooked there, and nothing else changes', async () => {
    const main = station('Main kitchen');
    const juice = station('Juice counter');

    await saveStations([main, juice]);
    await addDish(juice.id);

    const response = await putStations([{ ...main, name: 'Kitchen' }]);

    expect(response.status).toBe(409);
    expect((await readErrorBody(response)).error).toMatchObject({
      code: 'station.in_use',
      details: { items: 1 },
    });
    expect(await getStations()).toEqual([main, juice]);
  });

  it('refuse an empty list, repeated names and ids, and a wrong backup', async () => {
    const main = await addPrinter();
    const one = station('Main kitchen');
    const wrong: [string, IStation[]][] = [
      ['none', []],
      ['one name twice', [one, station('MAIN KITCHEN')]],
      ['one id twice', [one, { ...one, name: 'Other' }]],
      ['a backup alone', [{ ...one, backupPrinterId: main.id }]],
      [
        'one printer as both',
        [{ ...one, printerId: main.id, backupPrinterId: main.id }],
      ],
    ];

    for (const [name, stations] of wrong) {
      const response = await putStations(stations);

      expect(response.status, name).toBe(400);
    }
    expect(await getStations()).toEqual([]);
  });

  it('refuse a printer that is not there, or removed', async () => {
    const gone = await addPrinter();

    await call('DELETE', `/printers/${gone.id}`);

    for (const printerId of [newId(), gone.id]) {
      const response = await putStations([
        station('Main kitchen', { printerId }),
      ]);

      expect(response.status).toBe(404);
    }
    expect(await getStations()).toEqual([]);
  });
});

describe('two screens saving the stations', () => {
  it('refuses the older list, so a station just added is not removed', async () => {
    const main = station('Main kitchen');

    await saveStations([main]);

    const { version } = await getList();
    const tandoor = station('Tandoor');

    await saveStations([main, tandoor]);

    const stale = await call('PUT', '/stations', {
      version,
      stations: [{ ...main, name: 'Kitchen' }],
    });

    expect(stale.status).toBe(409);
    expect(await readCode(stale)).toBe('request.conflict');
    expect(await getStations()).toEqual([main, tandoor]);
  });
});

describe('who may use them, and what a change records', () => {
  it('lets whoever sets up printers or dishes read the stations', async () => {
    for (const permission of ['settings.manage', 'menu.manage'] as const) {
      const person = await signIn([permission]);

      expect((await call('GET', '/stations', undefined, person)).status).toBe(
        200,
      );
    }
  });

  it('lets a cook read the stations, and change nothing', async () => {
    const cook = await signIn(['kot.view']);
    const added = await addPrinter();

    expect((await call('GET', '/stations', undefined, cook)).status).toBe(200);
    for (const [method, path] of [
      ['GET', '/printers'],
      ['POST', '/printers'],
      ['PUT', `/printers/${added.id}`],
      ['DELETE', `/printers/${added.id}`],
      ['POST', `/printers/${added.id}/test`],
      ['PUT', '/stations'],
    ] as const) {
      const body = method === 'GET' ? undefined : {};
      const response = await call(method, path, body, cook);

      expect(response.status, `${method} ${path}`).toBe(403);
    }
  });

  it('writes an audit row and an event, and no address in the event', async () => {
    const added = await addPrinter();

    await saveStations([station('Main kitchen', { printerId: added.id })]);

    const events = await testDb.db.event.findMany({
      where: { type: 'printer.changed' },
      orderBy: { seq: 'asc' },
    });

    expect(events.map((event) => JSON.parse(event.payload).kind)).toEqual([
      'printer',
      'station',
    ]);
    expect(JSON.stringify(events)).not.toContain('192.168');
    expect(
      await testDb.db.auditLog.count({
        where: { action: { in: ['printer.create', 'stations.save'] } },
      }),
    ).toBe(2);
  });

  it('keeps each branch to its own printers and stations', async () => {
    const mine = await addPrinter();
    const hall = station('Main kitchen');

    await saveStations([hall]);

    const otherBranch = await createBranch(testDb.db);
    const other = await signIn(['settings.manage', 'kot.view'], otherBranch);

    expect(await getPrinters(other)).toEqual([]);
    expect(await getStations(other)).toEqual([]);
    expect(
      (await call('DELETE', `/printers/${mine.id}`, undefined, other)).status,
    ).toBe(404);
    expect(await readCode(await call('POST', '/printers', mine, other))).toBe(
      'request.id_reused',
    );
    expect(await readCode(await putStations([hall], other))).toBe(
      'request.id_reused',
    );
    expect(
      (await putStations([station('Theirs', { printerId: mine.id })], other))
        .status,
    ).toBe(404);
    expect(await getStations()).toEqual([hall]);
  });
});
