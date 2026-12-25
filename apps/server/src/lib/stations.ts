import type { TTx } from './transaction';

export const MAIN_STATION_NAME = 'Main kitchen';

/**
 * A dish needs a kitchen station, so every branch has one (decision 175). Answers the station
 * called Main kitchen, else the first one, else makes it.
 */
export async function ensureMainStation(
  tx: TTx,
  branchId: string,
): Promise<string> {
  const stations = await tx.station.findMany({
    where: { branchId, deletedAt: null },
    select: { id: true, name: true },
    orderBy: { id: 'asc' },
  });
  const found =
    stations.find((s) => s.name === MAIN_STATION_NAME) ?? stations[0];

  if (found) return found.id;

  const made = await tx.station.create({
    data: { branchId, name: MAIN_STATION_NAME },
    select: { id: true },
  });

  return made.id;
}
