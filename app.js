import { MAX_ITEMS, MAX_PEOPLE, decodeBill, encodeBill, formatMoney, parseMoney, settle, summary } from "./lib.js";

const $ = (id) => document.getElementById(id);
const STORE = "who-had-what";

const person = (id, name) => ({ id, name, colour: id - 1 });
const example = () => ({
  currency: "GBP", service: 12.5, discount: 0,
  people: [person(1, "Maya"), person(2, "Tom"), person(3, "Priya"), person(4, "Jo")],
  items: [
    { id: 1, name: "Garlic flatbread", price: 750, who: [1, 2, 3, 4] },
    { id: 2, name: "Margherita", price: 1150, who: [1] },
    { id: 3, name: "Sea bass", price: 2195, who: [2] },
    { id: 4, name: "Mushroom ragu", price: 1425, who: [3] },
    { id: 5, name: "Chicken Milanese", price: 1650, who: [4] },
    { id: 6, name: "Bottle of red", price: 2600, who: [2, 4] },
    { id: 7, name: "Tiramisu", price: 795, who: [1, 3] },
  ],
});
const blank = () => ({
  currency: bill.currency, service: bill.service, discount: 0,
  people: [person(1, ""), person(2, "")],
  items: [{ id: 1, name: "", price: 0, who: [] }],
});

function saved() {
  try {
    return decodeBill(localStorage.getItem(STORE) ?? "");
  } catch {
    return null; // Storage is switched off.
  }
}

const linked = location.hash ? decodeBill(location.hash.slice(1)) : null;
const own = saved();
let bill = linked ?? own ?? example();
let replaced = linked ? own : null; // The last bill, kept until the new one is edited.

const money = (pennies) => formatMoney(pennies, bill.currency);
const plain = (pennies) => (pennies / 100).toFixed(2);
const nextId = (list) => Math.max(0, ...list.map((entry) => entry.id)) + 1;
const nameOf = (p) => p.name || `Person ${bill.people.indexOf(p) + 1}`;
const say = (message) => { $("status").textContent = message; };

function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

// The rows are rebuilt only when one is added or removed, so typing never loses its place.

function buildItems() {
  $("items").replaceChildren(...bill.items.map((item) => {
    const name = make("input", { type: "text", value: item.name, placeholder: "What was it?", maxLength: 60, autocomplete: "off", ariaLabel: "What was ordered" });
    name.addEventListener("input", () => { item.name = name.value; refresh(); });

    const price = make("input", { type: "text", className: "price", inputMode: "decimal", value: item.price ? plain(item.price) : "", placeholder: "0.00", autocomplete: "off", ariaLabel: "Price" });
    price.addEventListener("input", () => {
      const pennies = price.value.trim() === "" ? 0 : parseMoney(price.value);
      price.setAttribute("aria-invalid", pennies === null);
      if (pennies !== null) item.price = pennies;
      refresh();
    });
    price.addEventListener("keydown", (event) => { if (event.key === "Enter") addItem(); });
    price.addEventListener("blur", () => { if (price.getAttribute("aria-invalid") !== "true" && item.price) price.value = plain(item.price); });

    const bin = make("button", { type: "button", className: "bin", textContent: "×" });
    bin.addEventListener("click", () => {
      const at = bill.items.indexOf(item);
      bill.items.splice(at, 1);
      buildItems();
      refresh();
      ($("items").children[Math.min(at, bill.items.length - 1)]?.querySelector("input") ?? $("add-item")).focus();
    });

    const chips = bill.people.map((p) => {
      const chip = make("button", { type: "button", className: `chip c${p.colour}` });
      chip.dataset.person = p.id;
      chip.addEventListener("click", () => {
        item.who = item.who.includes(p.id) ? item.who.filter((id) => id !== p.id) : [...item.who, p.id];
        refresh();
      });
      return chip;
    });
    const all = make("button", { type: "button", className: "chip all", textContent: "All", ariaLabel: "All of you had this" });
    all.addEventListener("click", () => {
      item.who = item.who.length === bill.people.length ? [] : bill.people.map((p) => p.id);
      refresh();
    });

    return make("li", {}, name, price, bin, make("div", { className: "who" }, ...chips, all));
  }));
}

function buildPeople() {
  $("people").replaceChildren(...bill.people.map((p) => {
    const name = make("input", { type: "text", value: p.name, placeholder: "Name", maxLength: 60, autocomplete: "off", ariaLabel: "Name" });
    name.addEventListener("input", () => { p.name = name.value; refresh(); });
    const bin = make("button", { type: "button", className: "bin", textContent: "×", hidden: bill.people.length === 1 });
    bin.addEventListener("click", () => {
      bill.people = bill.people.filter((other) => other !== p);
      for (const item of bill.items) item.who = item.who.filter((id) => id !== p.id);
      rebuild();
      $("people").querySelector("input").focus();
    });
    return make("li", { className: `c${p.colour}` },
      make("div", { className: "person" }, make("span", { className: "dot" }), name, make("span", { className: "sum" }), bin),
      make("p", { className: "parts" }));
  }));
  $("strip").replaceChildren(...bill.people.map((p) => make("div", { className: `c${p.colour}` }, make("span"))));
}

function partsText(entry) {
  const parts = entry.parts.map(({ name, sharedBy, amount }) => {
    const label = name || "Something";
    return `${sharedBy > 1 ? `${label} (1 of ${sharedBy})` : label} ${money(amount)}`;
  });
  if (entry.off) parts.push(`money off −${money(entry.off)}`);
  if (entry.service) parts.push(`service ${money(entry.service)}`);
  return parts.join(", ") || "Nothing yet";
}

/** Updates every number and chip in place. */
function refresh() {
  const result = settle(bill);
  $("total").textContent = money(result.total);
  $("total-note").textContent = result.unclaimed > 0 ? `${money(result.unclaimed)} still to claim` : `between ${bill.people.length}`;
  $("total-note").classList.toggle("warn", result.unclaimed > 0);

  result.people.forEach((entry, i) => {
    const row = $("people").children[i];
    row.querySelector(".sum").textContent = money(entry.owes);
    row.querySelector(".parts").textContent = partsText(entry);
    row.querySelector(".bin").ariaLabel = `Remove ${nameOf(bill.people[i])}`;
    const share = result.total ? entry.owes / result.total : 0;
    $("strip").children[i].style.width = `${share * 100}%`;
    $("strip").children[i].firstChild.textContent = share > 0.09 ? nameOf(bill.people[i]) : "";
  });

  bill.items.forEach((item, i) => {
    const row = $("items").children[i];
    row.classList.toggle("unclaimed", item.price > 0 && item.who.length === 0);
    row.querySelector(".bin").ariaLabel = `Remove ${item.name || "this"}`;
    for (const p of bill.people) {
      const chip = row.querySelector(`[data-person="${p.id}"]`);
      chip.textContent = nameOf(p);
      chip.setAttribute("aria-pressed", item.who.includes(p.id));
    }
  });

  $("add-person").hidden = bill.people.length >= MAX_PEOPLE;
  $("add-item").hidden = bill.items.length >= MAX_ITEMS;
  try { localStorage.setItem(STORE, encodeBill(bill)); } catch { /* Storage is switched off or full. */ }
}

function rebuild() {
  buildItems();
  buildPeople();
  $("service").value = String(bill.service);
  $("discount").value = bill.discount ? plain(bill.discount) : "";
  $("discount").placeholder = "0.00";
  $("currency").value = bill.currency;
  $("symbol").textContent = { GBP: "£", EUR: "€", USD: "$" }[bill.currency];
  refresh();
}

function addItem() {
  if (bill.items.length >= MAX_ITEMS) return;
  bill.items.push({ id: nextId(bill.items), name: "", price: 0, who: [] });
  buildItems();
  refresh();
  $("items").lastElementChild.querySelector("input").focus();
}

$("add-item").addEventListener("click", addItem);

$("add-person").addEventListener("click", () => {
  const used = new Set(bill.people.map((p) => p.colour));
  const colour = Array.from({ length: MAX_PEOPLE }, (_, i) => i).find((i) => !used.has(i));
  bill.people.push({ id: nextId(bill.people), name: "", colour });
  rebuild();
  $("people").lastElementChild.querySelector("input").focus();
});

$("service").addEventListener("input", () => {
  const text = $("service").value.trim().replace(",", ".");
  const value = text === "" ? 0 : Number(text);
  const valid = value >= 0 && value <= 100;
  $("problem").textContent = valid ? "" : "Service needs to be a number from 0 to 100.";
  if (valid) { bill.service = value; refresh(); }
});

$("discount").addEventListener("input", () => {
  const value = $("discount").value.trim() === "" ? 0 : parseMoney($("discount").value);
  $("problem").textContent = value === null ? "Money off needs to be an amount, like 10 or 7.50." : "";
  if (value !== null) { bill.discount = value; refresh(); }
});

$("currency").addEventListener("change", () => { bill.currency = $("currency").value; rebuild(); });

function showNewButton() {
  $("new").textContent = replaced ? "Bring back my last bill" : "New bill";
}

$("new").addEventListener("click", () => {
  const starting = !replaced;
  [bill, replaced] = starting ? [blank(), bill] : [replaced, null];
  showNewButton();
  rebuild();
  if (starting) $("people").querySelector("input").focus();
});

document.querySelector("main").addEventListener("input", () => { replaced = null; showNewButton(); });

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    say(done);
  } catch {
    say("The browser blocked copying. Check its clipboard permission and try again.");
  }
}

$("copy").addEventListener("click", () => copy(summary(bill), "Copied. Paste it into the chat."));
$("link").addEventListener("click", () => copy(`${location.origin}${location.pathname}#${encodeBill(bill)}`, "Link copied."));

showNewButton();
rebuild();
if (location.hash) {
  if (!linked) say("That link is broken, so it couldn’t be opened. Ask for a new one.");
  window.history.replaceState(null, "", location.pathname);
}
