import { describe, expect, it } from 'vitest';

import {
  sampleAddonGroups,
  sampleAddons,
  sampleAreas,
  sampleBranch,
  sampleCategories,
  sampleComboChoiceGroups,
  sampleComboChoiceOptions,
  sampleComboComponents,
  sampleCustomers,
  sampleHistory,
  sampleMenuItems,
  samplePriceOverrides,
  sampleRoles,
  sampleStaff,
  sampleStaffPins,
  sampleStations,
  sampleTables,
  sampleTaxRates,
  sampleVariants,
} from '../src/fixtures';
import { calculateBillTotals } from '../src/money/billTotals';
import { orderLifecycle } from '../src/rules/lifecycles';
import {
  billDiscountSchema,
  billSchema,
  customerSchema,
  kotLineSchema,
  kotSchema,
  orderLineChoiceSchema,
  orderLineSchema,
  orderSchema,
  paymentSchema,
  shiftSchema,
} from '../src/schemas/billing';
import {
  diningAreaSchema,
  diningTableSchema,
  PLAN_HEIGHT,
  PLAN_WIDTH,
} from '../src/schemas/floor';
import {
  addonGroupSchema,
  addonSchema,
  categorySchema,
  comboChoiceGroupSchema,
  comboChoiceOptionSchema,
  comboComponentSchema,
  itemVariantSchema,
  menuItemSchema,
  priceOverrideSchema,
  stationSchema,
  taxRateSchema,
} from '../src/schemas/menu';
import { staffPublicSchema } from '../src/schemas/staff';

const parseAll = (
  schema: { parse: (value: unknown) => unknown },
  rows: readonly unknown[],
): void => {
  for (const row of rows) schema.parse(row);
};

describe('the sample restaurant fits the shared schemas', () => {
  it.each([
    ['tax rates', taxRateSchema, sampleTaxRates],
    ['stations', stationSchema, sampleStations],
    ['categories', categorySchema, sampleCategories],
    ['menu items', menuItemSchema, sampleMenuItems],
    ['variants', itemVariantSchema, sampleVariants],
    ['add-on groups', addonGroupSchema, sampleAddonGroups],
    ['add-ons', addonSchema, sampleAddons],
    ['price overrides', priceOverrideSchema, samplePriceOverrides],
    ['combo parts', comboComponentSchema, sampleComboComponents],
    ['combo groups', comboChoiceGroupSchema, sampleComboChoiceGroups],
    ['combo options', comboChoiceOptionSchema, sampleComboChoiceOptions],
    ['areas', diningAreaSchema, sampleAreas],
    ['tables', diningTableSchema, sampleTables],
    ['staff', staffPublicSchema, sampleStaff],
    ['customers', customerSchema, sampleCustomers],
    ['shifts', shiftSchema, sampleHistory.shifts],
    ['orders', orderSchema, sampleHistory.orders],
    ['lines', orderLineSchema, sampleHistory.lines],
    ['combo picks', orderLineChoiceSchema, sampleHistory.lineChoices],
    ['KOTs', kotSchema, sampleHistory.kots],
    ['KOT lines', kotLineSchema, sampleHistory.kotLines],
    ['bills', billSchema, sampleHistory.bills],
    ['discounts', billDiscountSchema, sampleHistory.discounts],
    ['payments', paymentSchema, sampleHistory.payments],
  ] as const)('%s', (_name, schema, rows) => {
    expect(rows.length).toBeGreaterThan(0);
    parseAll(schema, rows);
  });
});

describe('the sample restaurant holds together', () => {
  const ids = (rows: readonly { id: string }[]): Set<string> =>
    new Set(rows.map((row) => row.id));

  it('keeps every table inside the floor plan, and clear of the others', () => {
    for (const table of sampleTables) {
      expect(table.x + table.width).toBeLessThanOrEqual(PLAN_WIDTH);
      expect(table.y + table.height).toBeLessThanOrEqual(PLAN_HEIGHT);

      const overlapping = sampleTables.filter(
        (other) =>
          other.id !== table.id &&
          other.areaId === table.areaId &&
          table.x < other.x + other.width &&
          other.x < table.x + table.width &&
          table.y < other.y + other.height &&
          other.y < table.y + table.height,
      );

      expect(overlapping, table.label).toEqual([]);
    }
  });

  it('has unique ids everywhere', () => {
    const all = [
      sampleTaxRates,
      sampleStations,
      sampleCategories,
      sampleMenuItems,
      sampleVariants,
      sampleAddonGroups,
      sampleAddons,
      samplePriceOverrides,
      sampleComboComponents,
      sampleComboChoiceGroups,
      sampleComboChoiceOptions,
      sampleAreas,
      sampleTables,
      sampleStaff,
      sampleRoles,
      sampleCustomers,
      ...Object.values(sampleHistory),
    ].flat() as { id: string }[];

    expect(ids(all).size).toBe(all.length);
  });

  it('gives every dish at least one variant and a unique short code', () => {
    for (const item of sampleMenuItems) {
      expect(sampleVariants.some((variant) => variant.itemId === item.id)).toBe(
        true,
      );
    }
    expect(new Set(sampleMenuItems.map((item) => item.code)).size).toBe(
      sampleMenuItems.length,
    );
  });

  it('gives every staff member a known role, a unique staff code and a sample PIN', () => {
    const roleIds = ids(sampleRoles);

    for (const person of sampleStaff) {
      expect(roleIds.has(person.roleId)).toBe(true);
      expect(sampleStaffPins[person.staffCode]).toMatch(/^\d{4,6}$/);
    }
    expect(new Set(sampleStaff.map((person) => person.staffCode)).size).toBe(
      sampleStaff.length,
    );
  });

  it('links every bill row to rows that exist', () => {
    const orderIds = ids(sampleHistory.orders);
    const lineIds = ids(sampleHistory.lines);
    const billIds = ids(sampleHistory.bills);
    const variantIds = ids(sampleVariants);
    const tableIds = ids(sampleTables);

    for (const order of sampleHistory.orders) {
      expect(order.branchId).toBe(sampleBranch.id);
      if (order.tableId) expect(tableIds.has(order.tableId)).toBe(true);
    }
    for (const line of sampleHistory.lines) {
      expect(orderIds.has(line.orderId)).toBe(true);
      expect(variantIds.has(line.variantId)).toBe(true);
    }
    for (const kotLine of sampleHistory.kotLines)
      expect(lineIds.has(kotLine.lineId)).toBe(true);
    for (const payment of sampleHistory.payments)
      expect(billIds.has(payment.billId)).toBe(true);
  });

  it('recomputes every bill to the same totals with the shared helper', () => {
    for (const bill of sampleHistory.bills) {
      const lines = sampleHistory.lines.filter(
        (line) => line.orderId === bill.orderId,
      );
      const discount = sampleHistory.discounts.find(
        (d) => d.billId === bill.id,
      );
      const totals = calculateBillTotals({
        lines: lines.map((line) => ({
          unitPricePaise: line.unitPricePaise,
          quantity: line.quantity,
          rateBasisPoints: line.taxRateBp,
        })),
        ...(discount && {
          billDiscount: { type: discount.type, value: discount.value },
        }),
        priceMode: 'exclusive',
        roundOffMode: 'nearest_rupee',
      });

      expect(bill.totalPaise).toBe(totals.totalPaise);
      expect(bill.cgstPaise).toBe(totals.cgstPaise);
    }
  });

  it('pays every bill exactly its total', () => {
    for (const bill of sampleHistory.bills) {
      const paid = sampleHistory.payments
        .filter((payment) => payment.billId === bill.id)
        .reduce((sum, payment) => sum + payment.amountPaise, 0);

      expect(paid).toBe(bill.totalPaise);
    }
  });

  it('numbers bills in order with no gaps, within the financial year', () => {
    const numbers = sampleHistory.bills.map((bill) =>
      Number(bill.billNo.split('/').at(-1)),
    );

    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
    for (const bill of sampleHistory.bills)
      expect(bill.billNo.length).toBeLessThanOrEqual(16);
  });

  it('restarts token numbers each day from 1', () => {
    for (const shift of sampleHistory.shifts) {
      const tokens = sampleHistory.orders
        .filter((order) => order.shiftId === shift.id && order.tokenNo !== null)
        .map((order) => order.tokenNo);

      expect(tokens).toEqual(tokens.map((_, index) => index + 1));
    }
  });

  it('closes every day with the cash the rules expect', () => {
    for (const shift of sampleHistory.shifts) {
      const shiftOrderIds = new Set(
        sampleHistory.orders
          .filter((o) => o.shiftId === shift.id)
          .map((o) => o.id),
      );
      const shiftBills = sampleHistory.bills.filter((bill) =>
        shiftOrderIds.has(bill.orderId),
      );
      const cashIn = sampleHistory.payments
        .filter((payment) => payment.method === 'cash')
        .filter((payment) =>
          shiftBills.some(
            (bill) => bill.id === payment.billId && bill.status === 'paid',
          ),
        )
        .reduce((sum, payment) => sum + payment.amountPaise, 0);

      expect(shift.expectedCashPaise).toBe(shift.openingCashPaise + cashIn);
    }
  });

  it('leaves every order of a closed day billed', () => {
    for (const order of sampleHistory.orders)
      expect(orderLifecycle.isFinal(order.status)).toBe(true);
  });

  it('matches the day totals in docs/rules/sample-restaurant.md', () => {
    const paidTotals = sampleHistory.shifts.map((shift) => {
      const shiftOrderIds = new Set(
        sampleHistory.orders
          .filter((o) => o.shiftId === shift.id)
          .map((o) => o.id),
      );

      return sampleHistory.bills
        .filter(
          (bill) => shiftOrderIds.has(bill.orderId) && bill.status === 'paid',
        )
        .reduce((sum, bill) => sum + bill.totalPaise, 0);
    });

    expect(paidTotals).toEqual([441600, 338100, 278900]);
    expect(sampleHistory.shifts.map((s) => s.expectedCashPaise)).toEqual([
      442600, 369900, 384100,
    ]);
    expect(sampleHistory.shifts.map((s) => s.countedCashPaise)).toEqual([
      442600, 367900, 384100,
    ]);
  });

  it('counts customer visits from paid bills only', () => {
    const farah = sampleCustomers.find((customer) => customer.name === 'Farah');

    expect(farah?.visitCount).toBe(2);
  });
});
