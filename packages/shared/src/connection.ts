// How a phone finds the main computer (docs/specs/everyday-connection.md).

/**
 * What `GET /api/v1/hello` answers. It needs no sign-in, so it says nothing but who the server is
 * and what a phone must know before it can use it.
 */
export interface IHello {
  /** Made once, at the server's first start. A phone ignores a machine that answers with another. */
  serverId: string;
  version: string;
  /** The oldest phone app this server still accepts. */
  minAppVersion: string;
  /** What this server can do, so a newer app can hide what an older server lacks. */
  features: string[];
  /** An update or a restore is running: stay paused. */
  maintenance: boolean;
}
