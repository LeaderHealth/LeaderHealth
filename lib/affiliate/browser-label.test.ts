import assert from "node:assert/strict";
import { test } from "node:test";
import { browserLabelFromAgent } from "./browser-label";

test("stored user agents display as a browser and operating system", () => {
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const cursor = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/1.7.0 Chrome/132.0.0.0 Electron/34.0.0 Safari/537.36";
  const edge = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
  assert.equal(browserLabelFromAgent(chrome), "Chrome on Windows");
  assert.equal(browserLabelFromAgent(cursor), "Cursor on Windows");
  assert.equal(browserLabelFromAgent(edge), "Edge on Windows");
  assert.equal(browserLabelFromAgent("Chrome on Windows"), "Chrome on Windows");
  assert.equal(browserLabelFromAgent(""), "Unknown browser");
});
