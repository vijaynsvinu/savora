/* ---------- flows, shared by the Flows page and the build notes ---------- */
/* node kinds: s = screen (id), a = person does, y = app does, d = choice with branches, e = end */
const FLOWS = [
  {
    id: 'bill',
    t: 'New bill and payment',
    who: 'Cashier at the counter',
    why: 'Every sale starts here. One New bill button covers tables, tokens, parcels and delivery.',
    n: [
      ['s', 'f-bill', 'Billing, counter'],
      ['a', 'Tap New bill, or press F1'],
      [
        'd',
        'What kind of bill?',
        [
          [
            'Table',
            [
              ['a', 'Search or pick a free table'],
              ['a', 'Set the number of guests'],
            ],
          ],
          ['Token', [['y', 'Next token number is given']]],
          ['Parcel', [['y', 'Token given, marked parcel']]],
          ['Delivery', [['a', 'Type phone, name and address']]],
        ],
      ],
      ['y', 'The new bill opens on the right'],
      [
        'a',
        'Add dishes: quick key, number key 1 to 0, or search by name or code',
      ],
      [
        'd',
        'When does the kitchen get it?',
        [
          ['Table bill', [['a', 'Tap Send to kitchen, a KOT prints']]],
          ['Token, parcel, delivery', [['y', 'Sent after payment']]],
        ],
      ],
      ['s', 'f-pay', 'Take payment, inside billing'],
      ['a', 'Pick UPI, cash, card or split. Cash shows the change.'],
      [
        'y',
        'Prints the bill, sends WhatsApp bill if asked, opens the next bill',
      ],
      ['e', "Table is free again and today's sales go up"],
    ],
    data: 'Bill: id, kind (table, token, parcel, delivery), table or token number, guests, customer, items (dish code, qty, note, sent qty), discount, status (open, held, printed, paid), payments.',
    rules: [
      'Token numbers start again each day from the number in Service style.',
      'A held bill stays in Open bills, marked Held.',
      'Items not yet sent to the kitchen show "not sent".',
    ],
  },
  {
    id: 'captain',
    t: 'Table service with a captain',
    who: 'Captain on the phone, kitchen, cashier',
    why: 'Orders are taken at the table and reach the kitchen and the bill at the same time.',
    n: [
      ['a', 'Guests arrive'],
      ['s', 'f-tables', 'Tables, floor plan'],
      ['a', 'Find the table by search, or tap it. Set guests, then Seat.'],
      ['s', 'f-captain', 'Captain order, phone'],
      ['a', 'Search by name or code, add dishes, tap Send'],
      [
        'y',
        "A KOT goes to the kitchen New lane, and the dishes go on the table's bill",
      ],
      ['s', 'f-kitchen', 'Kitchen screen'],
      ['y', 'When marked Ready, the table turns green and the captain is told'],
      ['a', 'Serve, then Print bill. The table turns yellow: wants the bill.'],
      ['s', 'f-pay', 'Take payment'],
      ['e', 'Paid. The table turns free.'],
    ],
    data: 'Table: id, area, seats, shape, position, status (free, ordering, eating, food ready, wants bill, late), guests, open bill id.',
    rules: [
      'Table colours: free dashed, ordering sage, eating white, food ready green, wants bill yellow, late red.',
      'A table order is late after 20 minutes in the kitchen.',
    ],
  },
  {
    id: 'token',
    t: 'Counter and token',
    who: 'Cashier, kitchen, customer',
    why: 'Pay first, then the kitchen cooks and the token screen calls the number.',
    n: [
      ['s', 'f-bill', 'Billing'],
      ['a', 'New bill, then Token or Parcel'],
      ['a', 'Add dishes'],
      ['s', 'f-pay', 'Take payment'],
      ['y', 'KOT goes to the kitchen with the token number'],
      ['s', 'f-kitchen', 'Kitchen screen'],
      ['a', 'Cook taps Ready, or Call token'],
      ['s', 'f-tokens', 'Token screen'],
      ['y', 'The number shows big under Now calling'],
      ['e', 'Customer collects. Kitchen taps Picked up.'],
    ],
    data: 'Token: number, bill id, kind (eat here, parcel), status (being made, ready, collected).',
    rules: ['Only shown when Service style is Counter and token, or Both.'],
  },
  {
    id: 'kitchen',
    t: 'Kitchen ticket',
    who: 'Cooks',
    why: 'Three lanes keep every order in view from arrival to pick up.',
    n: [
      ['y', 'A KOT arrives in New'],
      [
        'd',
        'Waiting 20 minutes or more?',
        [
          ['Yes', [['y', 'Card turns black and shows Late']]],
          ['No', [['y', 'Normal card']]],
        ],
      ],
      ['a', 'Start cooking moves it to Cooking'],
      ['a', 'Tap dishes to tick them off'],
      ['a', 'Ready moves it to Ready to serve'],
      [
        'd',
        'Token or table?',
        [
          ['Token', [['y', 'Number shows on the token screen']]],
          ['Table', [['y', 'Table shows Food ready']]],
        ],
      ],
      ['a', 'Picked up removes it'],
      ['e', 'Recall last brings back a ticket picked up by mistake'],
    ],
    data: 'KOT: number, bill id, station (main kitchen, tandoor, juice counter), lane (new, cooking, ready), items with done marks, time in.',
    rules: [
      'Make now adds up every dish still to cook, by station.',
      "Station filter shows only that station's tickets.",
    ],
  },
  {
    id: 'floor',
    t: 'Floor plan editor',
    who: 'Owner or manager',
    why: 'Set where tables are and how many seats each has.',
    n: [
      ['s', 'f-layout', 'Settings, floor plan'],
      ['a', 'Add table, or tap a table'],
      ['a', 'Drag to move, or nudge with the arrows'],
      ['a', 'Set seats from 1 to 12 and the shape: square, round or long'],
      [
        'd',
        'Does the table have guests now?',
        [
          ['Yes', [['y', 'It cannot be removed']]],
          ['No', [['a', 'Remove is allowed']]],
        ],
      ],
      ['a', 'Save layout'],
      ['s', 'f-tables', 'Tables'],
      ['e', 'Tables screen shows the new layout'],
    ],
    data: 'Layout: areas, each with tables (id, seats, shape, x, y, width, height). Positions are saved in plan units, not pixels.',
    rules: ['Cancel throws away changes since the last save.'],
  },
  {
    id: 'soldout',
    t: 'Sold out items',
    who: 'Kitchen or counter, on the phone',
    why: 'Stop selling a dish in two taps.',
    n: [
      ['s', 'f-soldout', 'Sold out items, phone'],
      ['a', 'Switch a dish off'],
      [
        'd',
        'For how long?',
        [
          ['1 hour', []],
          ['Rest of today', []],
          ['Until turned on', []],
        ],
      ],
      ['y', 'Billing and captain phones grey it out at once'],
      ['e', 'It turns back on by itself when the time ends'],
    ],
    data: 'Dish availability: dish code, off until (time, end of day, or none).',
    rules: ['Turn all back on clears every switch.'],
  },
  {
    id: 'checkin',
    t: 'Staff check-in',
    who: 'Every staff member',
    why: 'Attendance and pay come from these times.',
    n: [
      ['s', 'f-checkin', 'Staff check-in kiosk'],
      ['a', 'Search name or staff ID, tap your name'],
      ['a', 'Type your 4 number PIN'],
      [
        'd',
        'Already checked in?',
        [
          ['No', [['y', 'Check in time saved']]],
          ['Yes', [['y', 'Check out time saved']]],
        ],
      ],
      ['s', 'staff-attendance', 'Staff, attendance'],
      ['e', 'Payroll uses the hours'],
    ],
    data: 'Attendance: staff id, date, in time, out time, late minutes.',
    rules: ['Wrong PIN three times locks the name for 5 minutes.'],
  },
  {
    id: 'expense',
    t: 'Add expense',
    who: 'Owner or cashier, on the phone',
    why: 'Money paid out goes in quickly, so day close matches.',
    n: [
      ['s', 'f-expense', 'Add expense, phone'],
      [
        'd',
        'Is it a usual one?',
        [
          ['Yes', [['a', 'Tap it, the amount fills in']]],
          ['No', [['a', 'Type the amount, pick what for']]],
        ],
      ],
      ['a', 'Pick cash, UPI or card. Photo of the bill is optional.'],
      ['a', 'Save'],
      ['e', "Shows in cash book, day close and owner's today"],
    ],
    data: 'Expense: what for, amount, paid by, time, who, photo.',
    rules: ['Usual ones are made from the last 30 days of repeats.'],
  },
  {
    id: 'service',
    t: 'Service style',
    who: 'Owner, once at setup',
    why: 'The same app fits table restaurants, counters, or both.',
    n: [
      ['s', 'f-service', 'Settings, service style'],
      [
        'd',
        'Which style?',
        [
          [
            'Table service',
            [
              [
                'y',
                'Tables, floor plan and captain phones on. Token screen off.',
              ],
            ],
          ],
          [
            'Counter and token',
            [
              [
                'y',
                'Tables and captains off. Tokens and token screen on. Pay first.',
              ],
            ],
          ],
          ['Both', [['y', 'Everything on']]],
        ],
      ],
      ['e', 'Menus and New bill choices change on every device'],
    ],
    data: 'Setting: service style, first token number, reset tokens daily, token screen on, pay first, ask guests.',
    rules: [],
  },
  {
    id: 'live',
    t: 'Live updates on every device',
    who: 'Everyone, all the time',
    why: 'Like a chat app: when one person does something, every other screen shows it at once, with no refresh.',
    n: [
      ['a', 'A captain sends an order on the phone'],
      ['y', 'The change is saved on the main computer at the restaurant'],
      ['y', 'It is sent at once to every connected device'],
      [
        'd',
        'Which screens change?',
        [
          ['Kitchen screen', [['y', 'New ticket appears, with a sound']]],
          ['Billing', [['y', 'Items show on the table bill']]],
          ['Tables', [['y', 'Table turns to Eating']]],
          ['Owner phone', [['y', "Today's numbers update"]]],
        ],
      ],
      [
        'd',
        'Is a device offline?',
        [
          [
            'Yes',
            [
              ['y', 'It shows Offline and keeps its own changes waiting'],
              ['y', 'When back, it sends them and gets what it missed'],
            ],
          ],
          ['No', [['y', 'Nothing to do']]],
        ],
      ],
      ['e', 'Everyone sees the same thing within a second'],
    ],
    data: 'Event: number (always going up), time, device, person, type (like bill.item_added, kot.created, kot.status, table.status, dish.availability, payment.taken, staff.checkin, setting.changed), and what changed.',
    rules: [
      'Works on the restaurant Wi-Fi even when the internet is down.',
      'Two people changing the same bill: the main computer applies the changes in the order they arrive, and both screens show the result.',
      'A paid or closed bill is locked on every device at once.',
    ],
  },
  {
    id: 'design',
    t: 'Bill and payslip design',
    who: 'Owner',
    why: 'Make the printed bill and payslip look the way you want.',
    n: [
      ['s', 'f-billdesign', 'Settings, bill design'],
      ['a', 'Pick a ready layout'],
      ['a', 'Turn sections on or off, move them up or down'],
      ['a', 'Change paper size and text size, edit the thank you note'],
      ['y', 'The preview changes as you go'],
      ['a', 'Print a test, then Save'],
      ['s', 'f-payslipdesign', 'Settings, payslip design, works the same way'],
      ['e', 'Every bill and payslip uses the saved design'],
    ],
    data: 'Design: kind (bill, payslip), paper, text size, sections in order with on or off and their options.',
    rules: ['The bill must keep the GST details when GST is on.'],
  },
];
