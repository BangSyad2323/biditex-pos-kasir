// Helper untuk mendapatkan format YYYY-MM-DD sesuai timezone Indonesia (Asia/Jakarta)
export const getLocalDateString = (dateObj = new Date()) => {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(dateObj);
};