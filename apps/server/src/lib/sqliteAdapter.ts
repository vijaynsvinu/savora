import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

// SQLite has one connection here that writes, and Prisma runs a transaction's statements on it with
// waits in between. Anything else sent to it meanwhile would join that transaction: a read would see
// rows that are not saved yet, and a write would be lost if the transaction rolled back. So reads
// outside a transaction get a connection of their own, and writes wait their turn.

/** How many values one statement may carry in the SQLite that better-sqlite3 brings. */
const MAX_BIND_VALUES = 32_766;

type TConnection = Awaited<ReturnType<PrismaBetterSqlite3['connect']>>;
type TQuery = Parameters<TConnection['queryRaw']>[0];

/** One holder at a time, in the order they asked. Returns the function that lets the next one in. */
function createLock(): () => Promise<() => void> {
  let last: Promise<void> = Promise.resolve();

  return async () => {
    const before = last;
    let release: () => void = () => {};

    last = new Promise<void>((resolve) => (release = resolve));
    await before;

    return release;
  };
}

const isRead = (query: TQuery): boolean => /^\s*select\b/i.test(query.sql);

export class SqliteAdapter extends PrismaBetterSqlite3 {
  readonly #url: string;

  constructor(url: string) {
    super({ url });
    this.#url = url;
  }

  override async connect(): Promise<TConnection> {
    // The writer opens first, so the file is there and in place for the reader
    const writer = await super.connect();
    const reader = await new PrismaBetterSqlite3({ url: this.#url }).connect();

    // The reader can never change anything, whatever is sent to it
    await reader.executeScript('PRAGMA query_only = ON');

    const lock = createLock();
    const write = {
      queryRaw: writer.queryRaw.bind(writer),
      executeRaw: writer.executeRaw.bind(writer),
      executeScript: writer.executeScript.bind(writer),
      startTransaction: writer.startTransaction.bind(writer),
      dispose: writer.dispose.bind(writer),
    };

    // A COMMIT that failed can leave SQLite inside its transaction, holding its write lock, and
    // what came next would join it unsaved
    function endLeftOpen(): void {
      const { client } = writer as unknown as {
        client: { inTransaction: boolean; exec: (sql: string) => void };
      };

      if (client.inTransaction) client.exec('ROLLBACK');
    }

    /**
     * Waits for the turn to write. A transaction still open then is ended first, and if it cannot
     * be, this turn fails instead of answering as saved.
     */
    async function takeTurn(): Promise<() => void> {
      const release = await lock();

      try {
        endLeftOpen();

        return release;
      } catch (error) {
        release();

        throw error;
      }
    }

    async function inTurn<T>(work: () => Promise<T>): Promise<T> {
      const release = await takeTurn();

      try {
        return await work();
      } finally {
        release();
      }
    }

    writer.queryRaw = (query) =>
      isRead(query)
        ? reader.queryRaw(query)
        : inTurn(() => write.queryRaw(query));
    writer.executeRaw = (query) => inTurn(() => write.executeRaw(query));
    writer.executeScript = (script) =>
      inTurn(() => write.executeScript(script));
    // A transaction holds the turn until it commits or rolls back
    writer.startTransaction = async (isolationLevel) => {
      const release = await takeTurn();

      try {
        const tx = await write.startTransaction(isolationLevel);
        const commit = tx.commit.bind(tx);
        const rollback = tx.rollback.bind(tx);

        // Ended at once too, so the file is not kept locked until the next write
        const end = () => {
          try {
            endLeftOpen();
          } finally {
            release();
          }
        };

        tx.commit = () => commit().finally(end);
        tx.rollback = () => rollback().finally(end);

        return tx;
      } catch (error) {
        release();

        throw error;
      }
    };
    writer.dispose = async () => {
      await reader.dispose();
      await write.dispose();
    };
    // Left alone Prisma takes SQLite to allow 999 values, the limit of very old versions, and then
    // fails to read more rows than that together with their sizes (a big menu)
    writer.getConnectionInfo = () => ({
      maxBindValues: MAX_BIND_VALUES,
      supportsRelationJoins: false,
    });

    return writer;
  }
}
