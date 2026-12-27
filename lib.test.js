import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeBill, encodeBill, parseMoney, settle, shareOut, summary } from "./lib.js";

const people = ["Ada", "Ben", "Cy"].map((name, i) => ({ id: i + 1, name, colour: i }));
const bill = (changes) => ({ currency: "GBP", service: 0, discount: 0, people, items: [], ...changes });
const item = (price, who, name = "Thing") => ({ id: 1, name, price, who });
const add = (numbers) => numbers.reduce((a, b) => a + b, 0);

describe("parseMoney", () => {
  it("reads the ways people type prices", () => {
    assert.deepEqual(["12", "12.5", "12.50", "£12.50", "12,50", ".99", " 3 "].map(parseMoney), [1200, 1250, 1250, 1250, 1250, 99, 300]);
  });
  it("refuses anything unclear", () => {
    assert.deepEqual(["", ".", "abc", "1.234", "-4", "1e3"].map(parseMoney), Array(6).fill(null));
  });
});

describe("shareOut", () => {
  it("never loses or invents a penny", () => {
    assert.deepEqual(shareOut(100, [1, 1, 1]), [34, 33, 33]);
    assert.deepEqual(shareOut(1, [1, 1, 1]), [1, 0, 0]);
  });
  it("gives the odd penny to whoever has paid least", () => {
    assert.deepEqual(shareOut(100, [1, 1, 1], [50, 20, 50]), [33, 34, 33]);
  });
});

describe("settle", () => {
  it("charges people only for what they had", () => {
    const result = settle(bill({ items: [item(1000, [1]), item(600, [1, 2])] }));
    assert.deepEqual(result.people.map((p) => p.owes), [1300, 300, 0]);
  });
  it("shares service by what each person spent", () => {
    const result = settle(bill({ service: 10, items: [item(3000, [1]), item(1000, [2])] }));
    assert.deepEqual(result.people.map((p) => p.service), [300, 100, 0]);
  });
  it("takes money off before adding service", () => {
    const result = settle(bill({ service: 10, discount: 1000, items: [item(2000, [1])] }));
    assert.equal(result.total, 1100);
  });
  it("keeps unclaimed things out of everyone's share", () => {
    const result = settle(bill({ service: 10, items: [item(1000, [1]), item(500, [])] }));
    assert.equal(result.people[0].owes, 1100);
    assert.equal(result.unclaimed, 550);
  });
  it("copes with money off that is bigger than the bill", () => {
    assert.equal(settle(bill({ discount: 5000, items: [item(1000, [1])] })).total, 0);
  });
  it("adds up exactly for 2,000 random bills", () => {
    let seed = 7;
    const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let round = 0; round < 2000; round++) {
      const items = Array.from({ length: 1 + random(12) }, () => item(random(9999), people.map((p) => p.id).filter(() => random(2))));
      const service = random(4000) / 100;
      const discount = random(3000);
      const result = settle(bill({ items, service, discount }));
      const subtotal = add(items.map((i) => i.price));
      const off = Math.min(discount, subtotal);
      assert.equal(add(result.people.map((p) => p.owes)) + result.unclaimed, subtotal - off + Math.round(((subtotal - off) * service) / 100));
      for (const p of result.people) assert.equal(p.owes, p.food - p.off + p.service);
      for (const p of result.people) assert.ok(p.owes >= 0);
    }
  });
});

describe("links", () => {
  it("bring back the same bill, accents and emoji included", () => {
    const original = bill({ service: 12.5, discount: 250, items: [item(995, [1, 3], "Crème brûlée 🍮")] });
    assert.deepEqual(decodeBill(encodeBill(original)), original);
  });
  it("are refused when broken or tampered with", () => {
    const link = (value) => btoa(JSON.stringify(value));
    assert.equal(decodeBill("nonsense!"), null);
    assert.equal(decodeBill(link([1, "GBP", 500, 0, ["Ada"], []])), null);
    assert.equal(decodeBill(link([1, "GBP", 0, 0, ["Ada"], [["Tea", -5, [0]]]])), null);
    assert.equal(decodeBill(link([1, "GBP", 0, 0, ["Ada"], [["Tea", 5, [4]]]])), null);
  });
});

describe("summary", () => {
  it("is ready to paste", () => {
    const text = summary(bill({ service: 10, items: [item(1000, [1]), item(500, [])] }));
    assert.equal(text, "The bill was £16.50 including 10% service.\n\nAda: £11.00\nBen: £0.00\nCy: £0.00\nNot claimed yet: £5.50");
  });
});
