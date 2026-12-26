# Floor plan editor

| Key        | Value                                                                |
| ---------- | -------------------------------------------------------------------- |
| Module     | Settings (feature plan, Module 7, item 3)                            |
| Build plan | 3.1 `feature/floor-plan`                                             |
| Screens    | Floor plan editor `f-layout`                                         |
| Depends on | [Business settings](settings-business-tax-numbering.md) (the branch) |
| Status     | Server built (3.1). The editor screen is not built (W3)              |

## What it does

The owner or manager sets up the dining areas and tables: add a table, drag it
into place, set its seats (1 to 12) and shape (square, round or long), and
save. Positions are saved in plan units, not pixels, so the plan looks the
same on every screen size. Tables with guests can't be removed.

## User flow

Starts from BUILD-NOTES "Flow: Floor plan editor", with the branches it leaves out.

```mermaid
flowchart TD
  n0[["Settings, floor plan (f-layout)"]]
  a0["Pick an area, or add one"]
  n0 --> a0
  n1["Add table, or tap a table"]
  a0 --> n1
  n2["Drag to move, or nudge with the arrows"]
  n1 --> n2
  n3["Set seats from 1 to 12 and the shape: square, round or long"]
  n2 --> n3
  r0{"Remove it?"}
  n3 --> r0
  n4{"Does the table have guests now?"}
  r0 -->|Yes| n4
  n5["App: It cannot be removed"]
  n4 -->|Yes| n5
  n6["Remove is allowed"]
  n4 -->|No| n6
  n7["Save layout"]
  r0 -->|No| n7
  n5 --> n7
  n6 --> n7
  c0{"Cancel instead?"}
  n7 --> c0
  c1(["App: Throws away changes since the last save"])
  c0 -->|Yes| c1
  v1{"Someone else saved since you opened it?"}
  v3{"A removed table has guests?"}
  c0 -->|No| v1
  v2["App: Asks you to reload their layout first"]
  v1 -->|Yes| v2
  v1 -->|No| v3
  v4["App: Says which table, nothing is saved"]
  v3 -->|Yes| v4
  n8[["Tables (f-tables)"]]
  v3 -->|No| n8
  n9(["Tables screen shows the new layout on every device"])
  n8 --> n9
```

1. Settings, **Floor plan** (or **Edit layout** on the Tables screen).
2. Pick an area tab, or add an area (Main hall, Garden, AC room).
3. **Add table**, or tap a table. Drag to move it, or nudge with the arrows.
4. In the side panel, set the table name, seats (1 to 12) and shape.
5. **Remove** is allowed only when the table has no guests.
6. **Save layout**: the Tables screen on every device shows the new layout.
   **Cancel** throws away changes since the last save.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Floor plan editor (f-layout)
  participant API as PUT /api/v1/floor-plan
  participant SVC as floorPlan.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Tables screens, captain phones, New bill pickers
  UI->>API: GET /floor-plan on open
  API-->>UI: IFloorPlan with version
  P->>UI: Drags tables, adds T10, removes T3, Save layout
  UI->>API: saveFloorPlanBodySchema (version, areas with tables)
  API->>SVC: saveFloorPlan(staff, body)
  SVC->>DB: Transaction: Branch.layoutVersion + 1, only where it equals the body's version
  alt Someone saved since this editor opened
    SVC-->>UI: 409 layout.changed, editor offers to reload
  else A removed table has guests or an order
    SVC-->>UI: 409 table.in_use with the tables, rolled back
  else Saved
    SVC->>DB: Create, update and soft-delete DiningArea and DiningTable rows, AuditLog, Event, commit
    SVC-->>UI: 200 IFloorPlan with the new version
    SVC-)RT: After commit: layout.saved
    RT-)O: Reload the floor plan
  end
```

## API

| Method | Path          | Permission        | Body                      | Answer       |
| ------ | ------------- | ----------------- | ------------------------- | ------------ |
| GET    | `/floor-plan` | `table.manage`    | none                      | `IFloorPlan` |
| PUT    | `/floor-plan` | `settings.manage` | `saveFloorPlanBodySchema` | `IFloorPlan` |

```ts
saveFloorPlanBodySchema = z.object({
  version: z.number().int().min(0), // the version the editor opened with
  areas: z.array(
    z.object({
      id: z.uuid(), // made on the device for a new area
      name: z.string().trim().min(1).max(40),
      sortOrder: z.number().int().min(0),
      tables: z.array(
        z.object({
          id: z.uuid(), // made on the device for a new table
          label: z.string().trim().min(1).max(10), // unique in the branch
          seats: z.number().int().min(1).max(12),
          shape: z.enum(['square', 'round', 'long']),
          x: z.number().int().min(0),
          y: z.number().int().min(0),
        }),
      ),
    }),
  ),
});

// Both routes answer this. A table's width and height come from its shape.
interface IFloorPlan {
  version: number;
  areas: {
    id: string;
    name: string;
    sortOrder: number;
    tables: {
      id: string;
      label: string;
      seats: number;
      shape: 'square' | 'round' | 'long';
      x: number;
      y: number;
      width: number;
      height: number;
    }[];
  }[];
}
```

## Data

| Table           | Reads or writes | What changes                                     |
| --------------- | --------------- | ------------------------------------------------ |
| DiningArea      | writes          | Created, renamed, reordered, soft-deleted        |
| DiningTable     | writes          | Created, moved, seats and shape, soft-deleted    |
| Branch          | writes          | `layoutVersion` goes up by one with each save    |
| AuditLog, Event | writes          | One audit row for the save with before and after |

## Live events

| Event          | Sent when           | Screens that update                                               |
| -------------- | ------------------- | ----------------------------------------------------------------- |
| `layout.saved` | The layout is saved | Tables floor plan and list, captain phones, New bill table picker |

## Permissions

`settings.manage` to save. Without it the Edit layout button is hidden.

## Rules and edge cases

- **Whole-layout save:** the editor sends the full layout of the branch; the
  server works out what was added, changed and removed. A table may move to
  another area. A removed area or table sent again comes back.
- **Plan units:** 1000 by 600 per area, so screens scale it to fit (Vijay,
  decision 182). Every table lies inside it.
- **Size comes from the shape** (Vijay, decision 182): square 140 by 110,
  round 100 by 100, long 210 by 110. There is no free resize.
- **Labels are unique** in the branch, ignoring letter case (no two "T4"), or 400.
- **A table with guests** (its status isn't free, or it has an order) can be
  moved or reshaped but not removed (409 `table.in_use`). A save never
  changes a table's status or order.
- **Removing an area** needs all its tables removable.
- **A lost answer:** sending the same save again gets 409 `layout.changed`,
  as the first one went through. Reloading shows the saved plan.
- **Two editors at once:** the second save gets 409 `layout.changed`. Guests
  sitting down do not make an open editor old.
- **Limits:** 20 areas, 300 tables.
- **Service style counter and token:** the editor still works, but the Tables
  screen stays hidden.

## Done when

- [x] Add, move, reshape and remove tables, and add, rename and remove areas,
      in one save.
- [x] Seats outside 1 to 12 and repeated labels give 400.
- [x] Removing a table with guests or an order gives 409 `table.in_use`.
- [x] A save with an old version gives 409 `layout.changed`.
- [x] `layout.saved` is sent with the new plan.
- [ ] Another device reloads the plan on `layout.saved` (W3).

## Open questions

- **Plan unit size:** answered. 1000 by 600 (decision 182).
- **Table shapes and sizes:** answered. A fixed size for each shape
  (decision 182).
