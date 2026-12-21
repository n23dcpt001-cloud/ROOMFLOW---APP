const parsePositiveInt = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
};

const parseNonNegativeInt = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num >= 0 ? num : null;
};

const normalizeOptionalString = (value) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
};

const parseDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const str = String(value).trim();
  if (!str) return null;

  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    ) {
      return date;
    }
    return null;
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const parseMonth = (value) => {
  const num = parsePositiveInt(value);
  return num && num >= 1 && num <= 12 ? num : null;
};

const parseYear = (value) => {
  const num = parsePositiveInt(value);
  return num && num >= 2000 && num <= 2100 ? num : null;
};

const VALID_ROOM_STATUSES = ['AVAILABLE', 'OCCUPIED', 'MAINTENANCE'];
const VALID_CONTRACT_STATUSES = ['ACTIVE', 'EXPIRED', 'TERMINATED'];
const VALID_INVOICE_STATUSES = ['UNPAID', 'PAID', 'OVERDUE'];
const VALID_PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER'];

module.exports = {
  parsePositiveInt,
  parseNonNegativeInt,
  normalizeOptionalString,
  parseDate,
  parseMonth,
  parseYear,
  VALID_ROOM_STATUSES,
  VALID_CONTRACT_STATUSES,
  VALID_INVOICE_STATUSES,
  VALID_PAYMENT_METHODS,
};
