// Kiểm tra các tệp của add-in tải được như khi mở trong Word. Chạy: node --test
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const FILES = JSON.parse(/var FILES = (\[[^\]]*\])/.exec(read("index.html"))[1]);

test("mọi tệp index.html cần tải đều có và không lỗi cú pháp", () => {
  assert.ok(FILES.includes("app.js"));
  for (const f of FILES) new vm.Script(read(f), { filename: f });
});

test("các bộ kiểm tra chạy được theo đúng thứ tự tải của trang", () => {
  const page = vm.createContext({});
  for (const f of FILES.filter((f) => f !== "app.js")) vm.runInContext(read(f), page, { filename: f });
  for (const name of ["VnDict", "VnChecker", "LegalChecker", "FormatChecker", "DeadlineChecker", "ManifestTool"]) {
    assert.equal(vm.runInContext("typeof " + name, page), "object", "thiếu " + name);
  }
  assert.equal(vm.runInContext("VnChecker.loadDict()", page), true);
});

test("manifest.xml dùng đúng địa chỉ trang add-in", () => {
  const xml = require("../manifest-tool.js").build("https://vi-du.github.io/chinh-ta-viet/index.html?x=1#y");
  assert.ok(!xml.includes("TEN-GITHUB"));
  assert.ok(xml.includes('<SourceLocation DefaultValue="https://vi-du.github.io/chinh-ta-viet/index.html"/>'));
});
