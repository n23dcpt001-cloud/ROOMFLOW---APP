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

const VALID_ROOM_STATUSES = ['AVAILABLE', 'OCCUPIED', 'MAINTENANCE'];

module.exports = {
  parsePositiveInt,
  parseNonNegativeInt,
  normalizeOptionalString,
  VALID_ROOM_STATUSES,
};
