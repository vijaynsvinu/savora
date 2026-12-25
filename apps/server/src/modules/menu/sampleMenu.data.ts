/**
 * The sample South Indian menu that setup offers (decision 174): 48 common vegetarian dishes with
 * prices to edit. Each row is a short code, a name and a price in paise. It is for real shops to
 * start from, unlike the made-up restaurant in `@savora/shared/fixtures`.
 */
export const SOUTH_INDIAN_MENU: readonly {
  category: string;
  dishes: readonly (readonly [
    code: string,
    name: string,
    pricePaise: number,
  ])[];
}[] = [
  {
    category: 'Breakfast',
    dishes: [
      ['IDL', 'Idli (2 pcs)', 4000],
      ['TID', 'Thatte Idli', 5000],
      ['RID', 'Rava Idli', 5500],
      ['VDA', 'Medu Vada', 3500],
      ['IDV', 'Idli Vada', 6000],
      ['KBT', 'Khara Bath', 4500],
      ['KSB', 'Kesari Bath', 4500],
      ['CCB', 'Chow Chow Bath', 7000],
      ['PNG', 'Pongal', 6000],
      ['PRI', 'Poori Sagu', 6500],
    ],
  },
  {
    category: 'Dosa',
    dishes: [
      ['PDS', 'Plain Dosa', 6000],
      ['MDS', 'Masala Dosa', 8000],
      ['SDS', 'Set Dosa', 7000],
      ['RDS', 'Rava Dosa', 8500],
      ['RMD', 'Rava Masala Dosa', 10000],
      ['ODS', 'Onion Dosa', 8500],
      ['BDS', 'Benne Dosa', 9000],
      ['MSD', 'Mysore Masala Dosa', 9500],
      ['UTP', 'Onion Uttapam', 8000],
      ['NDS', 'Neer Dosa', 7500],
    ],
  },
  {
    category: 'Rice',
    dishes: [
      ['BBB', 'Bisi Bele Bath', 7000],
      ['LMR', 'Lemon Rice', 6000],
      ['TMR', 'Tamarind Rice', 6000],
      ['CRR', 'Curd Rice', 6000],
      ['TOR', 'Tomato Bath', 6000],
      ['CCR', 'Coconut Rice', 6500],
      ['VGP', 'Veg Pulao', 9000],
    ],
  },
  {
    category: 'Meals',
    dishes: [
      ['SIM', 'South Indian Meals', 12000],
      ['MML', 'Mini Meals', 8000],
      ['CHM', 'Chapati Meals', 10000],
      ['SBR', 'Sambar Rice', 7000],
      ['RSR', 'Rasam Rice', 6000],
    ],
  },
  {
    category: 'Snacks',
    dishes: [
      ['MBJ', 'Mangalore Bajji', 5000],
      ['ONP', 'Onion Pakoda', 5000],
      ['MVD', 'Masala Vada', 4000],
      ['MRB', 'Mirchi Bajji', 4500],
      ['BND', 'Aloo Bonda', 4500],
    ],
  },
  {
    category: 'Sweets',
    dishes: [
      ['GBJ', 'Gulab Jamun (2 pcs)', 5000],
      ['MPK', 'Mysore Pak', 4000],
      ['PYS', 'Payasam', 4500],
      ['HLW', 'Carrot Halwa', 6000],
    ],
  },
  {
    category: 'Drinks',
    dishes: [
      ['FCF', 'Filter Coffee', 2500],
      ['TEA', 'Tea', 2000],
      ['BDM', 'Badam Milk', 4000],
      ['BTM', 'Buttermilk', 2500],
      ['LAS', 'Sweet Lassi', 5000],
      ['LJC', 'Lime Juice', 3500],
      ['MLK', 'Hot Milk', 2500],
    ],
  },
];
