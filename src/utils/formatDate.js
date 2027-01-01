// Dates are shown in Bangladesh time. Columns without a zone hold UTC.
export const formatDate = (value, withTime = false) => {
  if (!value) return "–";
  const date = new Date(/Z$|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`);
  return date.toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    ...(withTime && { timeStyle: "short" }),
  });
};
