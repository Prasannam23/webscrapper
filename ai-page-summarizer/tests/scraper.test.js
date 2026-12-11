import test from "node:test";
import assert from "node:assert/strict";
import { extractContent } from "../lib/scraper.js";
import { isPrivateIp } from "../lib/security.js";

test("extractContent keeps article text and drops nav/scripts", () => {
  const html = `<html><head><title>Hello</title></head><body>
    <nav>Home About Contact us today for more info</nav>
    <article>
      <h1>Big headline</h1>
      <p>${"This is a long paragraph about something interesting. ".repeat(5)}</p>
      <script>alert('x')</script>
    </article>
    <footer>Copyright footer text that should not appear anywhere</footer>
  </body></html>`;
  const { title, text } = extractContent(html);
  assert.equal(title, "Hello");
  assert.match(text, /interesting/);
  assert.doesNotMatch(text, /alert|Copyright|Home About/);
});

test("isPrivateIp blocks internal ranges and allows public ones", () => {
  for (const ip of ["127.0.0.1", "10.0.0.5", "192.168.1.1", "169.254.169.254", "::1", "::ffff:127.0.0.1", "::ffff:7f00:1"]) {
    assert.equal(isPrivateIp(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "93.184.216.34"]) {
    assert.equal(isPrivateIp(ip), false, ip);
  }
});
