// multicast-dns ships no types. Only what lib/localName.ts uses.
declare module 'multicast-dns' {
  import type { EventEmitter } from 'node:events';
  import type { RemoteInfo, Socket } from 'node:dgram';

  export interface IQuestion {
    name: string;
    type: string;
    class?: string;
  }

  export interface IRecord {
    name: string;
    type: 'A' | 'PTR' | 'SRV' | 'TXT';
    ttl: number;
    /** Tells others to drop what they remembered for this name. */
    flush?: boolean;
    data: string | string[] | { port: number; target: string };
  }

  export interface IQuery {
    id?: number;
    questions: IQuestion[];
  }

  export interface IResponse {
    id?: number;
    questions?: IQuestion[];
    answers: IRecord[];
    additionals?: IRecord[];
  }

  export interface IMulticastDns extends EventEmitter {
    on(event: 'query', listener: (q: IQuery, from: RemoteInfo) => void): this;
    on(event: 'response', listener: (r: IResponse) => void): this;
    on(event: 'error' | 'warning', listener: (error: Error) => void): this;
    on(event: 'ready', listener: () => void): this;
    respond(response: IResponse, done?: (error?: Error | null) => void): void;
    respond(
      response: IResponse,
      to: RemoteInfo,
      done?: (error?: Error | null) => void,
    ): void;
    query(name: string, type: string, to?: RemoteInfo): void;
    destroy(done?: () => void): void;
    send(value: IQuery & { type: string }, to: RemoteInfo): void;
  }

  export default function createMulticastDns(options?: {
    socket?: Socket;
    port?: number;
    ip?: string;
    bind?: string;
    interface?: string;
    multicast?: boolean;
  }): IMulticastDns;
}
