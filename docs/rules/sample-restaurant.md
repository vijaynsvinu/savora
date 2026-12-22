# The sample restaurant

Sample data that every feature can be built and tried on. It lives in code at
[`packages/shared/src/fixtures/sampleRestaurant.ts`](../../packages/shared/src/fixtures/sampleRestaurant.ts)
and is imported as `@savora/shared/fixtures`. A test checks that every row
fits the shared schemas, that every link points to a row that exists, and
that every bill adds up with the shared totals helper.

**Never use it in a real restaurant.** The GSTIN and FSSAI number are made up
in the right shape, and the PINs are public.

## How features use it

- **The seed script** (`pnpm db:seed`, `apps/server/src/scripts/seedDevData.ts`)
  loads the parts whose tables exist. Today that is the business, branch,
  roles and the first three people. Each feature that adds tables also adds
  their rows from this fixture to the seed, in the same pull request, so the
  sample restaurant grows with the app.
- The seed's cashier and cook roles were made before the default roles
  existed, so their permissions are a little narrower (no `bill.discount` or
  `dish.availability` for the cashier, no `menu.view` for the cook). The next
  pull request that changes the seed should take every role from
  `DEFAULT_ROLES` and update the sign-in guide's example.
- **Tests** import it for real-looking data instead of making their own.
- **The walkthroughs** in [day-walkthroughs.md](day-walkthroughs.md) start
  from it.
- The ids are fixed (`sampleId(kind, n)`), so guides, `.http` files and tests
  can name them. The business, branch, owner, Asha and Ravi have the same ids
  as the seed already uses.

## The restaurant

Savora Sample Kitchen, Indiranagar, Bengaluru (Karnataka, state code 29),
branch code `MN`. Prices without GST, rounded to the rupee, service style
both (tables and tokens), tokens from 1 each day, pay first for tokens.

## People

| Name    | Role    | Staff ID | PIN                                    |
| ------- | ------- | -------- | -------------------------------------- |
| Owner   | Owner   | OWN-1    | 1111 (and password `owner-password-1`) |
| Asha    | Cashier | CSH-1    | 1234                                   |
| Ravi    | Cook    | CK-1     | 5678                                   |
| Meena R | Manager | MGR-1    | 2222                                   |
| Imran K | Captain | CPT-1    | 3333                                   |
| Divya S | Captain | CPT-2    | 4444                                   |
| Lakshmi | Cook    | CK-2     | 5555                                   |
| Suresh  | Helper  | HLP-1    | 6666                                   |

Roles and their permissions are the [default roles](permissions.md).

## Menu

Three stations: Main kitchen, Tandoor, Beverages. One tax rate: GST 5%.

| Code | Dish                 | Sizes and prices                        | Station      |
| ---- | -------------------- | --------------------------------------- | ------------ |
| IDL  | Idli (2 pcs)         | ₹40                                     | Main kitchen |
| VDA  | Medu Vada            | ₹35                                     | Main kitchen |
| MDS  | Masala Dosa          | ₹80 (add-ons below)                     | Main kitchen |
| RVD  | Rava Dosa            | ₹90 (add-ons below)                     | Main kitchen |
| PBM  | Paneer Butter Masala | Half ₹140, Full ₹240                    | Main kitchen |
| DAL  | Dal Tadka            | ₹150                                    | Main kitchen |
| CHC  | Chicken Curry        | Half ₹160, Full ₹280                    | Main kitchen |
| VBR  | Veg Biryani          | ₹180                                    | Main kitchen |
| CBR  | Chicken Biryani      | Half ₹160, Full ₹260 (parcel Full ₹270) | Main kitchen |
| EBR  | Egg Biryani          | ₹190                                    | Main kitchen |
| BNA  | Butter Naan          | ₹45                                     | Tandoor      |
| TRT  | Tandoori Roti        | ₹25                                     | Tandoor      |
| FCF  | Filter Coffee        | ₹30                                     | Beverages    |
| MSL  | Mango Lassi          | ₹70                                     | Beverages    |
| MTC  | Masala Chai          | ₹25                                     | Beverages    |
| GJM  | Gulab Jamun (2 pcs)  | ₹50                                     | Main kitchen |

- **Dosa extras** (pick up to 3): Ghee ₹20, Extra butter ₹15, Cheese ₹25.
- **South Indian Breakfast** combo ₹120: Idli and Medu Vada, plus "Choose a
  drink" (exactly one): Filter Coffee or Masala Chai at no extra, Mango Lassi
  +₹30.
- **Veg Thali** combo ₹199: 2 Butter Naan and a Gulab Jamun, plus "Choose a
  curry" (exactly one): Paneer Butter Masala Half or Dal Tadka, and "Add a
  drink" (none or one): Mango Lassi +₹30 or Masala Chai.

## Tables

| Area        | Tables                                     |
| ----------- | ------------------------------------------ |
| Main hall   | T1, T2 (2 seats), T3 to T6 (4), T7, T8 (6) |
| Family room | F1, F2 (4), F3 (6), F4 (8)                 |
| Outside     | O1, O2 (2)                                 |

## Customers

Kiran (9811111111), Farah (9822222222), a customer with no name
(9833333333), Rahul (9844444444) and Neha (9855555555). Visit counts are
worked out from the paid bills below. Points are off, so balances are 0.

## Three closed days of bills

Dec 19 to 21, 2026: 19 bills numbered `MN/26-27/00001` to `00019`, with every
order type, combos, two split payments (cash plus UPI), a 10% discount
approved by Meena, a flat ₹50 discount within the cashier's limit, and one
cash bill cancelled on Dec 20 (the cash went back out of that day's drawer).
Every day opened with ₹3,000; Dec 20 closed ₹20 short.

| Day    | Bills           | Paid total | Cash expected at close | Counted   |
| ------ | --------------- | ---------- | ---------------------- | --------- |
| Dec 19 | 8               | ₹4,416.00  | ₹4,426.00              | ₹4,426.00 |
| Dec 20 | 6 (1 cancelled) | ₹3,381.00  | ₹3,699.00              | ₹3,679.00 |
| Dec 21 | 5               | ₹2,789.00  | ₹3,841.00              | ₹3,841.00 |
