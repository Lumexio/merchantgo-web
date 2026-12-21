// Days as the restaurant sees them: this browser's zone, never UTC (20:00 in Mexico is already tomorrow in UTC).

/** A date in this browser's zone as YYYY-MM-DD, `days` before today. */
export const localDay = (days = 0) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

/** This browser's IANA time zone, sent with day-based queries so the server counts the same days. */
export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
