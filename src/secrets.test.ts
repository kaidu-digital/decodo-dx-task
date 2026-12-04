import assert from "node:assert/strict";
import { test } from "node:test";
import { redactText, sanitize } from "./secrets.ts";

// Fake key. The tests pass keys in explicitly and never read .env.
const KEY = "zyte-fake-key-0123456789abcdef";
const KEYS = [KEY];
// Zyte API auth: the key is the Basic-auth user name, the password is empty.
const ZYTE_BASIC = `Basic ${Buffer.from(`${KEY}:`).toString("base64")}`;
const B64_KEY_COLON = Buffer.from(`${KEY}:`).toString("base64");

function assertNoSecret(value: unknown): void {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  assert.ok(!text.includes(KEY), "raw key leaked");
  assert.ok(!text.includes(B64_KEY_COLON), "Base64 of key: leaked");
}

test("strips a Zyte-style Authorization header by name in every header shape", () => {
  const raw = {
    request: {
      headers: { Authorization: ZYTE_BASIC, "Content-Type": "application/json" },
      proxyHeaders: { "proxy-authorization": ZYTE_BASIC },
      customHttpRequestHeaders: [
        { name: "authorization", value: ZYTE_BASIC },
        { name: "Accept-Language", value: "lt" },
      ],
      tuples: [
        ["Authorization", ZYTE_BASIC],
        ["Accept", "*/*"],
      ],
    },
    fetchHeaders: new Headers({ Authorization: ZYTE_BASIC, "X-Trace": "1" }),
  };

  const out = sanitize(raw, KEYS);

  assert.deepEqual(out, {
    request: {
      headers: { "Content-Type": "application/json" },
      proxyHeaders: {},
      customHttpRequestHeaders: [{ name: "Accept-Language", value: "lt" }],
      tuples: [["Accept", "*/*"]],
    },
    fetchHeaders: { "x-trace": "1" },
  });
  assertNoSecret(out);
});

test("strips a Zyte-style Authorization header by name in text", () => {
  const dump = `> POST /v1/extract HTTP/1.1\r\n> Authorization: ${ZYTE_BASIC}\r\n> Content-Type: application/json`;
  const out = redactText(dump, []); // no keys: name matching alone must do it
  assert.equal(out, "> POST /v1/extract HTTP/1.1\r\n> Authorization: Basic [STRIPPED]\r\n> Content-Type: application/json");

  const json = JSON.stringify({ Authorization: ZYTE_BASIC });
  assert.equal(redactText(json, []), '{"Authorization":"Basic [STRIPPED]"}');
});

test("value fallback replaces the key and the Base64 of key: without a header name", () => {
  const text = `failed: https://api.example.com/?apikey=${KEY} creds=${B64_KEY_COLON}`;
  const out = redactText(text, KEYS);
  assert.equal(out, "failed: https://api.example.com/?apikey=[STRIPPED] creds=[STRIPPED]");
  assertNoSecret(sanitize({ error: text, nested: [text] }, KEYS));
});

test("leaves other data alone", () => {
  const data = {
    title: "BETAFPV Meteor65 Pro II – FPV drono surinkimo rinkinys",
    price: 134.99,
    currency: "EUR",
    inStock: true,
    note: null,
    message: "Missing authorization header",
  };
  assert.deepEqual(sanitize(data, KEYS), data);
});
