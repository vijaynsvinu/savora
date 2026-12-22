// Small pure functions shared by several features. Feature-only logic stays in its Service.

export const parsePositiveInteger = (
  value: unknown,
  defaultValue: number,
): number => {
  const parsedValue = Number(value);

  return Number.isInteger(parsedValue) && parsedValue > 0
    ? parsedValue
    : defaultValue;
};

// Prisma returns BigInt for some id columns and JSON.stringify can't write BigInt
export const setupBigIntSerialization = (): void => {
  (BigInt.prototype as any).toJSON = function () {
    return this.toString();
  };
};
