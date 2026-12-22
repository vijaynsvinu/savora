# Floor plan editor

| Key        | Value                                                                |
| ---------- | -------------------------------------------------------------------- |
| Module     | Settings (feature plan, Module 7, item 3)                            |
| Build plan | 3.1 `feature/floor-plan`                                             |
| Screens    | Floor plan editor `f-layout`                                         |
| Depends on | [Business settings](settings-business-tax-numbering.md) (the branch) |
| Status     | Not built                                                            |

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
  c0 -->|No| v1
  v2["App: Asks you to reload their layout first"]
  v1 -->|Yes| v2
  n8[["Tables (f-tables)"]]
  v1 -->|No| n8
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
  SVC->>DB: Read current areas, tables and open orders
  alt A removed table has an open order
    SVC-->>UI: 409 table.in_use with the table
  else Someone saved since this editor opened (version differs)
    SVC-->>UI: 409 layout.changed, editor offers to reload
  end
  SVC->>DB: Transaction: create, update and soft-delete DiningArea and DiningTable rows, AuditLog, Event
  SVC-->>UI: 200 IFloorPlan with the new version
  SVC-)RT: After commit: layout.saved
  RT-)O: Reload the floor plan
```

## API

| Method | Path          | Permission        | Body                      | Answer       |
| ------ | ------------- | ----------------- | ------------------------- | ------------ |
| GET    | `/floor-plan` | `table.manage`    | none                      | `IFloorPlan` |
| PUT    | `/floor-plan` | `settings.manage` | `saveFloorPlanBodySchema` | `IFloorPlan` |

```ts
saveFloorPlanBodySchema = z.object({
  version: z.string(), // the layout's updatedAt when the editor opened
  areas: z.array(
    z.object({
      id: z.uuid(), // made on the device for a new area
      name: z.string().trim().min(1).max(40),
      sortOrder: z.number().int(),
      tables: z.array(
        z.object({
          id: z.uuid(), // made on the device for a new table
          label: z.string().trim().min(1).max(10), // unique in the branch
          seats: z.number().int().min(1).max(12),
          shape: z.enum(['square', 'round', 'long']),
          x: z.number().int().min(0),
          y: z.number().int().min(0),
          width: z.number().int().min(1),
          height: z.number().int().min(1),
        }),
      ),
    }),
  ),
});
```

## Data

| Table                       | Reads or writes | What changes                                     |
| --------------------------- | --------------- | ------------------------------------------------ |
| DiningArea                  | writes          | Created, renamed, reordered, soft-deleted        |
| DiningTable                 | writes          | Created, moved, seats and shape, soft-deleted    |
| Order                       | reads           | Open orders block removing their table           |
| AuditLog, Event, SyncOutbox | writes          | One audit row for the save with before and after |

## Live events

| Event          | Sent when           | Screens that update                                               |
| -------------- | ------------------- | ----------------------------------------------------------------- |
| `layout.saved` | The layout is saved | Tables floor plan and list, captain phones, New bill table picker |

## Permissions

`settings.manage` to save. Without it the Edit layout button is hidden.

## Rules and edge cases

- **Whole-layout save:** the editor sends the full layout of the branch; the
  server works out what was added, changed and removed.
- **Plan units:** a grid of 1000 by 600 units per area (this spec's proposal),
  so screens scale it to fit.
- **Labels are unique** in the branch (no two "T4"), or 400.
- **A table with guests** can be moved or resized but not removed (409
  `table.in_use`); its status and order stay.
- **Removing an area** needs all its tables removable.
- **Two editors at once:** the second save gets 409 `layout.changed`.
- **Service style counter and token:** the editor still works, but the Tables
  screen stays hidden.

## Done when

- [ ] Add, move, resize and remove tables, and add, rename and remove areas,
      in one save.
- [ ] Seats outside 1 to 12 and repeated labels give 400.
- [ ] Removing a table with an open order gives 409 `table.in_use`.
- [ ] A save with an old version gives 409 `layout.changed`.
- [ ] `layout.saved` makes another device reload the plan.

## Open questions

- **Plan unit size:** 1000 by 600 per area is a proposal.
- **Table shapes and sizes:** does each shape have a fixed size, or can the
  owner resize tables freely? The prototype sets size from the shape.
