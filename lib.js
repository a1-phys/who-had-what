// All money is in whole pennies (or cents), so nothing is ever lost to rounding.

export const MAX_PEOPLE = 10;
export const MAX_ITEMS = 100;
const MAX_PENNIES = 100_000_000;
const CURRENCIES = ["GBP", "EUR", "USD"];

/** "12.5", "£12.50" and "12,50" all give 1250. Anything unclear gives null. */
export function parseMoney(text) {
  const match = /^(\d{0,6})(?:[.,](\d{0,2}))?$/.exec(text.trim().replace(/^[£€$]\s*/, ""));
  if (!match || (!match[1] && !match[2])) return null;
  return Number(match[1] || 0) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export function formatMoney(pennies, currency) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).format(pennies / 100);
}

/**
 * Shares out a whole number of pennies in proportion to the weights.
 * Leftover pennies go to the largest fractions, then to whoever has paid least so far.
 */
export function shareOut(total, weights, paidSoFar = weights.map(() => 0)) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum === 0) return weights.map(() => 0);
  const shares = weights.map((weight) => Math.floor((total * weight) / sum));
  const leftover = total - shares.reduce((a, b) => a + b, 0);
  weights
    .map((weight, i) => ({ i, fraction: (total * weight) % sum }))
    .sort((a, b) => b.fraction - a.fraction || paidSoFar[a.i] - paidSoFar[b.i] || a.i - b.i)
    .slice(0, leftover)
    .forEach(({ i }) => { shares[i] += 1; });
  return shares;
}

/** Works out what each person owes. The people plus anything unclaimed always equal the total. */
export function settle({ people, items, service, discount }) {
  const food = people.map(() => 0);
  const parts = people.map(() => []);
  let unclaimedFood = 0;

  for (const item of items) {
    const eaters = people.map((person) => (item.who.includes(person.id) ? 1 : 0));
    const count = eaters.reduce((a, b) => a + b, 0);
    if (count === 0) {
      unclaimedFood += item.price;
      continue;
    }
    shareOut(item.price, eaters, food).forEach((amount, i) => {
      if (!eaters[i]) return;
      food[i] += amount;
      parts[i].push({ name: item.name, sharedBy: count, amount });
    });
  }

  const subtotal = items.reduce((sum, item) => sum + item.price, 0);
  const money = [...food, unclaimedFood];
  const off = shareOut(Math.min(discount, subtotal), money);
  const afterDiscount = money.map((amount, i) => amount - off[i]);
  const tip = shareOut(Math.round(((subtotal - Math.min(discount, subtotal)) * service) / 100), afterDiscount);
  const owed = afterDiscount.map((amount, i) => amount + tip[i]);

  return {
    total: owed.reduce((a, b) => a + b, 0),
    unclaimed: owed[people.length],
    people: people.map((person, i) => ({ ...person, owes: owed[i], food: food[i], service: tip[i], off: off[i], parts: parts[i] })),
  };
}

/** The message people paste into a group chat. */
export function summary(bill) {
  const money = (pennies) => formatMoney(pennies, bill.currency);
  const result = settle(bill);
  const lines = result.people.map((person) => `${person.name || "Someone"}: ${money(person.owes)}`);
  if (result.unclaimed > 0) lines.push(`Not claimed yet: ${money(result.unclaimed)}`);
  const service = bill.service > 0 ? ` including ${bill.service}% service` : "";
  return `The bill was ${money(result.total)}${service}.\n\n${lines.join("\n")}`;
}

export function encodeBill(bill) {
  const compact = [
    1,
    bill.currency,
    bill.service,
    bill.discount,
    bill.people.map((person) => person.name),
    bill.items.map((item) => [item.name, item.price, item.who.map((id) => bill.people.findIndex((p) => p.id === id))]),
  ];
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** Reads a bill from a link. Links can be edited by anyone, so everything is checked. Null if it isn't valid. */
export function decodeBill(text) {
  let raw;
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!Array.isArray(raw) || raw[0] !== 1) return null;
  const [, currency, service, discount, names, items] = raw;
  const isPennies = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_PENNIES;
  const isName = (s) => typeof s === "string" && s.length <= 60;
  if (!CURRENCIES.includes(currency) || !isPennies(discount)) return null;
  if (typeof service !== "number" || !(service >= 0 && service <= 100)) return null;
  if (!Array.isArray(names) || names.length < 1 || names.length > MAX_PEOPLE || !names.every(isName)) return null;
  if (!Array.isArray(items) || items.length > MAX_ITEMS) return null;
  const isItem = (item) =>
    Array.isArray(item) && isName(item[0]) && isPennies(item[1]) && Array.isArray(item[2]) &&
    item[2].every((i) => Number.isInteger(i) && i >= 0 && i < names.length);
  if (!items.every(isItem)) return null;

  return {
    currency, service, discount,
    people: names.map((name, i) => ({ id: i + 1, name, colour: i })),
    items: items.map(([name, price, who], i) => ({ id: i + 1, name, price, who: [...new Set(who)].map((n) => n + 1) })),
  };
}
