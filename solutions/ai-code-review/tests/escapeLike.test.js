// Minimal node:test suite for escapeLikeTerm (run: node --test tests/escapeLike.test.js)
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { escapeLikeTerm } = require("../utils/escapeLike");

describe("escapeLikeTerm", () => {
  it("escapes percent and underscore", () => {
    assert.equal(escapeLikeTerm("50% off_now"), "50\\% off\\_now");
  });

  it("escapes backslash before wildcards (order)", () => {
    assert.equal(escapeLikeTerm("a\\b%c_d"), "a\\\\b\\%c\\_d");
  });

  it("leaves plain text unchanged", () => {
    assert.equal(escapeLikeTerm("Alice"), "Alice");
  });
});
