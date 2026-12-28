// Kiểm tra phần soát căn cứ pháp lý không dùng AI (legal-checker.js). Chạy: node --test
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../legal-checker.js");

const check = (text) => L.check(text, { year: 2026 });

const CASES = [
  // [tên, đoạn văn, trạng thái, gợi ý]
  ["số hiệu của luật khác", "Bộ luật Dân sự số 92/2015/QH13", "sai", ["91/2015/QH13"]],
  ["sai khóa Quốc hội", "Bộ luật Lao động số 45/2019/QH13", "sai", ["45/2019/QH14"]],
  ["năm ở tương lai", "Nghị định số 30/2027/NĐ-CP", "sai", []],
  ["năm của luật không tồn tại", "Bộ luật Dân sự 2016", "sai", ["Bộ luật Dân sự 2015"]],
  ["luật đã hết hiệu lực", "Luật Đất đai 2013", "het_hieu_luc", ["Luật Đất đai 2024"]],
  ["luật được thay bằng luật tên khác", "Luật Căn cước công dân 2014", "het_hieu_luc", ["Luật Căn cước 2023"]],
  ["ngày không có thật", "ngày 30 tháng 02 năm 2026", "sai", []],
  ["29/02 của năm không nhuận", "ngày 29/02/2026", "sai", []],
  ["năm theo ngày khác năm trong số hiệu", "Nghị định số 30/2020/NĐ-CP ngày 05/3/2021", "canh_bao", []],
  ["thiếu năm ban hành", "Luật Tố cáo", "luu_y", []],
];
for (const [name, text, status, suggestions] of CASES) {
  test("bắt lỗi: " + name, () => {
    assert.deepEqual(check(text).map((i) => [i.status, i.suggestions]), [[status, suggestions]]);
  });
}

for (const text of [
  "Bộ luật Tố tụng hình sự số 101/2015/QH13",
  "Nghị định số 30/2020/NĐ-CP ngày 05/3/2020",
  "Luật Đất đai 2024",
  "ngày 29/02/2028",
]) {
  test("không báo nhầm: " + text, () => assert.deepEqual(check(text), []));
}

test("bảng dữ liệu luật nhất quán với nhau", () => {
  const exists = (key) => {
    const [title, year] = key.split("|");
    assert.ok(L.LAWS[title], "thiếu luật: " + key);
    assert.ok(L.LAWS[title].versions.includes(Number(year)), "thiếu năm ban hành: " + key);
  };
  for (const [number, key] of Object.entries(L.NUMBERS)) {
    exists(key);
    assert.equal(number.split("/")[1], key.split("|")[1], "năm trong số hiệu không khớp: " + number);
  }
  for (const [old, next] of Object.entries(L.REPLACED)) {
    exists(old);
    exists(next.by);
  }
});
