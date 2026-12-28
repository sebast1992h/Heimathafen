export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
export const normText = (s: string) => s.toLocaleLowerCase("de").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
