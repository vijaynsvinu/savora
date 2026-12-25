import type { IPresenceClient } from '@savora/shared';

import { logger } from './logger';

export interface IPresenceTimes {
  /** How long a branch must be quiet before the list goes out. */
  quietMs?: number;
  /** The longest a change waits, however often others keep coming. */
  maxWaitMs?: number;
}

interface IPresenceSenderOptions extends IPresenceTimes {
  readList: (branchId: string) => Promise<IPresenceClient[]>;
  send: (branchId: string, list: IPresenceClient[]) => void;
}

interface IBranchPresence {
  timer?: ReturnType<typeof setTimeout>;
  /** When the oldest change that no send has read yet happened. */
  pendingSince?: number;
  /** The number of the newest send that began, and of the newest that finished. */
  started: number;
  finished: number;
  lastList?: IPresenceClient[];
}

function isSameList(a: IPresenceClient[], b: IPresenceClient[]): boolean {
  const toKey = (list: IPresenceClient[]) =>
    JSON.stringify(
      list
        .map((entry) => [entry.id, entry.name, entry.kind])
        .sort(([x], [y]) => String(x).localeCompare(String(y))),
    );

  return toKey(a) === toKey(b);
}

/**
 * Sends who is connected once a branch's joins and leaves settle, not on each one. After the Wi-Fi
 * drops, about 60 devices come back within seconds, and only the last list matters.
 */
export function createPresenceSender({
  quietMs = 1000,
  maxWaitMs = 5000,
  readList,
  send,
}: IPresenceSenderOptions) {
  const branches = new Map<string, IBranchPresence>();
  let isStopped = false;

  function getBranch(branchId: string): IBranchPresence {
    const found = branches.get(branchId);

    if (found) return found;

    const branch: IBranchPresence = { started: 0, finished: 0 };

    branches.set(branchId, branch);

    return branch;
  }

  async function sendNow(branchId: string): Promise<void> {
    const branch = getBranch(branchId);
    const number = ++branch.started;

    // This send reads every change so far; one that comes during the read starts a new wait
    branch.pendingSince = undefined;

    // Called by a timer, so a failure here must be caught or it would stop the server
    try {
      const list = await readList(branchId);

      // A slow send must not overwrite what a later one already said
      if (isStopped || number < branch.finished) return;

      branch.finished = number;

      if (branch.lastList && isSameList(branch.lastList, list)) return;

      send(branchId, list);
      branch.lastList = list;
    } catch (error) {
      logger.error('Could not send who is connected.', error);
      // The change is still unsent, so try again after another wait
      changed(branchId);
    }
  }

  function changed(branchId: string): void {
    if (isStopped) return;

    const branch = getBranch(branchId);
    // A clock that only goes forward, so a time sync cannot hold the list back
    const now = performance.now();

    branch.pendingSince ??= now;
    clearTimeout(branch.timer);

    const untilCap = branch.pendingSince + maxWaitMs - now;

    branch.timer = setTimeout(
      () => void sendNow(branchId),
      Math.max(0, Math.min(quietMs, untilCap)),
    );
  }

  return {
    /** Call on every join and leave of the branch. */
    changed,

    /** The list last sent to the branch, for a device that has just connected. */
    getLastList(branchId: string): IPresenceClient[] | undefined {
      return isStopped ? undefined : branches.get(branchId)?.lastList;
    },

    /** Ends every wait, so nothing is sent while the server shuts down. */
    stop(): void {
      isStopped = true;

      for (const branch of branches.values()) clearTimeout(branch.timer);
    },
  };
}
