import { z } from 'zod';

import { uuidSchema } from './ids';
import { stationSchema, type TStation } from './schemas/menu';

// Printers and kitchen stations (docs/specs/everyday-printing.md)

export const PRINTER_CONNECTIONS = ['usb', 'network'] as const;
export const PRINTER_ROLES = ['counter', 'station'] as const;
export const DEFAULT_PRINTER_PORT = 9100;
export const MAX_PRINTERS = 20;
export const MAX_STATIONS = 20;

// A printer is on the shop's own network, so the server is never told to connect anywhere else
// A Linux printer device, or a Windows printer's name: no slashes, no drive, not `.` or `..`. A name
// is only ever a name: the print step (6.1) must hand it to the system, never open it as a file
const USB_ADDRESS = /^(\/dev\/(usb\/)?lp\d+|(?!\.{1,2}$)[^\\/:]+)$/;

const PRIVATE_IPV4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

/** `192.168.1.50` or `192.168.1.50:9100` as `ip:port`, or null when it is neither. */
export function toNetworkAddress(value: string): string | null {
  const [ip = '', port = String(DEFAULT_PRINTER_PORT), ...rest] =
    value.split(':');
  const isPort = /^\d{1,5}$/.test(port) && +port >= 1 && +port <= 65_535;

  return rest.length === 0 &&
    z.ipv4().safeParse(ip).success &&
    PRIVATE_IPV4.test(ip) &&
    isPort
    ? `${ip}:${Number(port)}`
    : null;
}

export const savePrinterBodySchema = z
  .object({
    /** Made on the device for a new printer. */
    id: uuidSchema,
    name: z.string().trim().min(1).max(40),
    connection: z.enum(PRINTER_CONNECTIONS),
    address: z.string().trim().min(1).max(100),
    paperWidth: z.union([z.literal(58), z.literal(80)]),
    role: z.enum(PRINTER_ROLES),
  })
  .transform((printer, context) => {
    if (printer.connection === 'usb') {
      if (USB_ADDRESS.test(printer.address)) return printer;

      context.addIssue({
        code: 'custom',
        message: 'Type the printer name, or its device like /dev/usb/lp0.',
        path: ['address'],
      });

      return z.NEVER;
    }

    const address = toNetworkAddress(printer.address);

    if (!address) {
      context.addIssue({
        code: 'custom',
        message: 'Type the printer address on your network, like 192.168.1.50.',
        path: ['address'],
      });

      return z.NEVER;
    }

    return { ...printer, address };
  });

// `id` is made on the device for a new station
const stationBodySchema = stationSchema
  .omit({ branchId: true })
  .refine((station) => !station.backupPrinterId || station.printerId, {
    message: 'Pick a printer before a backup printer.',
    path: ['backupPrinterId'],
  })
  .refine(
    (station) =>
      !station.printerId || station.printerId !== station.backupPrinterId,
    {
      message: 'The backup must be a different printer.',
      path: ['backupPrinterId'],
    },
  );

function isRepeated(values: string[]): boolean {
  return new Set(values).size !== values.length;
}

export const saveStationsBodySchema = z.object({
  /** The version the screen read the list with. */
  version: z.number().int().min(0),
  /** The whole list: a station that is left out is removed. */
  stations: z
    .array(stationBodySchema)
    .min(1, 'Keep at least one station.')
    .max(MAX_STATIONS)
    .refine((list) => !isRepeated(list.map((station) => station.id)), {
      message: 'A station is repeated.',
    })
    .refine(
      (list) => !isRepeated(list.map((station) => station.name.toLowerCase())),
      { message: 'Two stations have the same name.' },
    ),
});

export type TSavePrinterBody = z.infer<typeof savePrinterBodySchema>;
export type TSaveStationsBody = z.infer<typeof saveStationsBodySchema>;

export interface IPrinter {
  id: string;
  name: string;
  connection: (typeof PRINTER_CONNECTIONS)[number];
  address: string;
  paperWidth: 58 | 80;
  role: (typeof PRINTER_ROLES)[number];
}

export type IStation = Omit<TStation, 'branchId'>;

export interface IStationList {
  version: number;
  stations: IStation[];
}

export interface IPrinterTestResult {
  ok: boolean;
  message: string;
}

/** The payload of `printer.changed`. Screens read those again; it carries no printer address. */
export interface IPrinterChangedPayload {
  kind: 'printer' | 'station';
  ids: string[];
}
