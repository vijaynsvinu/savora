// Stock quantities are whole numbers of thousandths of a base unit, so 2.5 g is
// 2500. Bill lines count whole dishes and do not use these.

/** "2.5" becomes 2500. Returns null when it is not a valid quantity. */
export const parseQuantityToThousandths = (text: string): number | null => {
  const match = /^(\d+)(?:\.(\d{1,3}))?$/.exec(text.trim());

  if (!match) return null;

  const whole = Number(match[1]);
  const thousandths = Number((match[2] ?? '').padEnd(3, '0'));
  const total = whole * 1000 + thousandths;

  return Number.isSafeInteger(total) ? total : null;
};

/** 2500 becomes "2.5", 2000 becomes "2" and 1250 becomes "1.25". */
export const formatQuantity = (thousandths: number): string => {
  const sign = thousandths < 0 ? '-' : '';
  const absolute = Math.abs(thousandths);
  const whole = Math.floor(absolute / 1000);
  const fraction = String(absolute % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '');

  return fraction ? `${sign}${whole}.${fraction}` : `${sign}${whole}`;
};
