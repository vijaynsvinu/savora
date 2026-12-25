# Tokens and the customer token screen

| Key        | Value                                                                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, item 14); Kitchen item 7                                                                                             |
| Build plan | 4.10 `feature/tokens-and-captains`, W4 (token screen)                                                                                                 |
| Screens    | Token screen `f-tokens`, customer token screen `common-token`, counter `f-bill`                                                                       |
| Depends on | [New bill](billing-new-bill.md), [Payment](billing-payment.md), [Kitchen screen](kitchen-screen-lanes.md), [Service style](settings-service-style.md) |
| Status     | Not built                                                                                                                                             |

## What it does

At a counter-and-token restaurant the customer pays first, gets a token number
on the bill, and watches a TV that shows their number under "Being prepared",
then big under "Now calling" when the kitchen marks it ready. Token numbers
restart each day from a set number.

## User flow

Starts from BUILD-NOTES "Flow: Counter and token", with the branches it leaves out.

```mermaid
flowchart TD
  n0[["Billing (f-bill)"]]
  n1["New bill, then Token or Parcel"]
  n0 --> n1
  t0["App: Next token number of the day"]
  n1 --> t0
  n2["Add dishes"]
  t0 --> n2
  pf{"Pay first on?"}
  n2 --> pf
  n3[["Take payment (f-pay)"]]
  pf -->|Yes| n3
  sk["Send to kitchen, pay later"]
  pf -->|No| sk
  n4["App: KOT goes to the kitchen with the token number"]
  n3 --> n4
  sk --> n4
  n5[["Kitchen screen (f-kitchen)"]]
  n4 --> n5
  bm["App: Token shows under Being prepared"]
  n4 --> bm
  n6["Cook taps Ready, or Call token"]
  n5 --> n6
  two{"Every KOT of this token ready?"}
  n6 --> two
  wt["App: Waits for the other station"]
  two -->|No| wt
  n7[["Token screen (f-tokens)"]]
  two -->|Yes| n7
  n8["App: The number shows big under Now calling"]
  n7 --> n8
  n9(["Customer collects. Kitchen taps Picked up, or it leaves after 10 minutes."])
  n8 --> n9
```

1. Counter: **New bill**, then **Token** (eat here) or **Parcel**. The next
   token number is given.
2. Add dishes, take payment. With "pay first" on, the KOT goes to the kitchen
   with the token number when payment is done; the token number prints on the
   bill.
3. The token screen (a TV, opened on any device as the token screen) shows the
   number under **Being prepared**.
4. The cook taps **Ready** (or **Call token** to call it again). The number
   moves to **Ready, please collect**, big under **Now calling**.
5. The customer collects; the kitchen taps **Picked up**. Tokens also leave
   the screen 10 minutes after they are ready.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant PAY as Payment (f-pay)
  participant SVC as payments and kot services
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant K as Kitchen screen (f-kitchen)
  participant T as Token screen (f-tokens)
  participant API as POST /api/v1/kots/:kotId/call
  PAY->>SVC: Pay token 26 (pay first)
  SVC->>DB: Transaction: Bill, Payment, Kot (token 26), Event
  SVC-)RT: kot.created
  RT-)K: Token 26 in New
  RT-)T: 26 under Being prepared
  K->>SVC: Ready (see the kitchen screen spec)
  SVC-)RT: kot.status ready (the KOT says whether every KOT of its order is ready)
  alt Every KOT of token 26 is ready
    RT-)T: 26 moves to Now calling, with a chime
  else Another station is still cooking
    RT-)T: 26 stays under Being prepared
  end
  K->>API: Call token again
  API->>SVC: callToken(staff, kotId)
  SVC->>DB: Transaction: AuditLog, Event
  SVC-)RT: token.called
  RT-)T: 26 flashes under Now calling again
  K->>SVC: Picked up
  SVC-)RT: kot.status picked_up
  RT-)T: 26 leaves the screen
```

## API

| Method | Path                | Permission                           | Body | Answer        |
| ------ | ------------------- | ------------------------------------ | ---- | ------------- |
| GET    | `/tokens/board`     | `token_screen` device, or `kot.view` | none | `ITokenBoard` |
| POST   | `/kots/:kotId/call` | `kot.update`                         | none | `IKot`        |

The token screen is an approved device of kind `token_screen` (see
[Device pairing](everyday-device-pairing.md)). Nobody signs in on it, so the
board route accepts that device's secret on its own, with no staff token.
A `token_screen` device may use exactly two things: this route and the
Socket.IO room `branch:<id>:tokens` (only token events, see
[Live updates](everyday-live-updates.md)); on reconnect it reloads the board
from the same route. Everything else
answers 403. Staff screens reach the same route with `kot.view`.

```ts
interface ITokenBoard {
  nowCalling: number | null; // the last token called or marked ready
  ready: { tokenNo: number; readyAt: string }[]; // newest first
  beingMade: { tokenNo: number; since: string }[];
}
```

## Data

| Table           | Reads or writes | What changes                                                                                         |
| --------------- | --------------- | ---------------------------------------------------------------------------------------------------- |
| NumberSequence  | writes          | `token` series: period = business date when restart daily is on, else one period that never restarts |
| Order           | reads           | `tokenNo`, `tokenKind`                                                                               |
| Kot             | reads           | Lane gives being made, ready and picked up                                                           |
| Setting         | reads           | `service.style` token options (first number, restart daily, screen on, pay first)                    |
| AuditLog, Event | writes          | Call token                                                                                           |

## Live events

| Event                | Sent when                    | Screens that update        |
| -------------------- | ---------------------------- | -------------------------- |
| `kot.created`        | A token's KOT is made        | Token screen (being made)  |
| `kot.status`         | Ready or picked up           | Token screen               |
| `token.called` (new) | The cook calls a token again | Token screen (Now calling) |

## Permissions

`kot.update` to call a token. The token screen device reads only.

## Rules and edge cases

- **Focus mode** (decision 142): the customer token screen is a locked focus
  screen; leaving it needs a 2-second press on Exit and a manager's PIN. See
  [Focus mode](everyday-focus-mode.md).
- **Numbers** restart each business day at the first number set in Service
  style (when "restart daily" is on), from `lib/numbering`, never `count + 1`.
- **A token with dishes at two stations** has two KOTs; the token is ready
  only when every KOT of that order is ready.
- **Pay first or pay after:** with pay first off, a token bill is sent with
  **Send to kitchen** like a table bill, and paid later.
- **Leaving the screen:** a ready token leaves 10 minutes after it is ready,
  or when picked up, whichever comes first.
- **Screen off:** when the token screen setting is off, the menu hides it and
  the board route still works (for the kitchen).
- **Offline TV:** shows its last board with a small Offline mark, and reloads
  the board when it reconnects.

## Done when

- [ ] Token numbers restart each business day at the set number.
- [ ] Pay-first tokens send their KOT on payment; pay-after tokens on Send to
      kitchen.
- [ ] The board shows being made, ready and now calling from the KOT lanes.
- [ ] A two-station token is ready only when both KOTs are ready.
- [ ] Call token sends `token.called`; ready tokens drop after 10 minutes.
- [ ] A `token_screen` device with no staff token reads the board, joins the
      token room, reloads the board on reconnect, and gets 403 on any other
      route or room.

## Open questions

- **Prep time on the screen:** the prototype's customer screen shows "About 5
  min" beside each token being prepared. Where does that time come from
  (average prep time per dish is a Later kitchen report)? Leave it out of V1?
- **Two token screens in the prototype** (`f-tokens` and `common-token`) look
  different. Which one is the real one?
- **A sound when a token is called:** on, off, or a setting?
