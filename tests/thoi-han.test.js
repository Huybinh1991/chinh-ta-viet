// Kiểm tra phần tính thời hạn tố tụng (deadline-checker.js). Chạy: node --test
// Các mức tối đa ở đây khớp với bảng LIMITS trong add-in; khi luật thay đổi phải sửa cả hai nơi.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../deadline-checker.js");

// "Hôm nay" cố định để kết quả không đổi theo ngày chạy
const run = (text, today = new Date(2026, 11, 28)) => D.check(text, { today });
const statuses = (text, today) => run(text, today).issues.map((i) => i.status);

test("01 tháng = 30 ngày: mốc đúng thì không báo lỗi", () => {
  assert.deepEqual(statuses("Tạm giam 02 tháng, từ ngày 01/01/2026 đến ngày 01/3/2026."), []);
});

test("mốc kết thúc sai: báo lỗi và gợi ý đúng ngày, giữ kiểu viết", () => {
  let [i] = run("Tạm giam 02 tháng, từ ngày 01/01/2026 đến ngày 10/3/2026.").issues;
  assert.equal(i.status, "sai");
  assert.equal(i.display, "10/3/2026");
  assert.deepEqual(i.suggestions, ["01/3/2026"]);
  [i] = run("Tạm giam 02 tháng, từ ngày 01 tháng 01 năm 2026 đến ngày 10 tháng 3 năm 2026.").issues;
  assert.deepEqual(i.suggestions, ["ngày 01 tháng 3 năm 2026"]);
});

test("tính đúng qua ngày 29/02 của năm nhuận", () => {
  assert.deepEqual(statuses("Tạm giữ 03 ngày, từ ngày 28/02/2028 đến ngày 01/3/2028."), []);
  const [i] = run("Tạm giam 02 tháng, từ ngày 01/01/2028 đến ngày 10/03/2028.").issues;
  assert.deepEqual(i.suggestions, ["29/02/2028"]);
});

// LỖI ĐÃ BIẾT: đang gợi ý "29/2/2028", thiếu số 0 mà chính phần Soát thể thức yêu cầu. Sửa xong thì bỏ { todo }.
test("gợi ý ngày rơi vào tháng 1, 2 phải có số 0 phía trước", { todo: "gợi ý đang thiếu số 0" }, () => {
  const [i] = run("Tạm giam 02 tháng, từ ngày 01/01/2028 đến ngày 10/3/2028.").issues;
  assert.deepEqual(i.suggestions, ["29/02/2028"]);
});

test("đọc được thời hạn viết bằng chữ và ngày viết đầy đủ", () => {
  assert.deepEqual(run("Tạm giam hai tháng.").rows, ["Tạm giam 2 tháng"]);
  assert.match(run("Tạm giam 03 (ba) tháng, từ ngày 05 tháng 3 năm 2026 đến ngày 02 tháng 6 năm 2026.").rows[0],
    /^Tạm giam 3 tháng, từ 05\/03\/2026 đến 02\/06\/2026 \(90 ngày\)/);
});

// [cụm từ, loại tội, mức tối đa được phép, mức vượt]
const MAX = [
  ["Tạm giữ", "", "03 ngày", "04 ngày"],
  ["Gia hạn tạm giữ", "", "03 ngày", "04 ngày"],
  ["Tạm giam", "ít nghiêm trọng", "02 tháng", "03 tháng"],
  ["Tạm giam", "nghiêm trọng", "03 tháng", "04 tháng"],
  ["Tạm giam", "rất nghiêm trọng", "04 tháng", "05 tháng"],
  ["Tạm giam", "đặc biệt nghiêm trọng", "04 tháng", "05 tháng"],
  ["Gia hạn tạm giam", "ít nghiêm trọng", "01 tháng", "02 tháng"],
  ["Gia hạn tạm giam", "nghiêm trọng", "02 tháng", "03 tháng"],
  ["Gia hạn tạm giam", "rất nghiêm trọng", "03 tháng", "04 tháng"],
  ["Gia hạn tạm giam", "đặc biệt nghiêm trọng", "04 tháng", "05 tháng"],
  ["Thời hạn điều tra", "ít nghiêm trọng", "02 tháng", "03 tháng"],
  ["Thời hạn điều tra", "nghiêm trọng", "03 tháng", "04 tháng"],
  ["Thời hạn điều tra", "rất nghiêm trọng", "04 tháng", "05 tháng"],
  ["Thời hạn điều tra", "đặc biệt nghiêm trọng", "04 tháng", "05 tháng"],
];
for (const [kind, crime, ok, over] of MAX) {
  test(`mức tối đa: ${kind} ${crime || "(mọi loại tội)"} là ${ok}`, () => {
    const tail = crime ? ` về tội ${crime}.` : ".";
    assert.deepEqual(statuses(`${kind} ${ok}${tail}`), []);
    assert.deepEqual(statuses(`${kind} ${over}${tail}`), ["sai"]);
  });
}

test("chưa rõ loại tội: chỉ nhắc lưu ý, trừ khi vượt mức của mọi loại tội", () => {
  assert.deepEqual(statuses("Tạm giam 03 tháng."), ["luu_y"]);
  assert.deepEqual(statuses("Tạm giam 05 tháng."), ["sai"]);
});

test("cảnh báo khi còn từ 0 đến 10 ngày", () => {
  const text = "Tạm giam 02 tháng, từ ngày 01/11/2026 đến ngày 30/12/2026.";
  assert.deepEqual(statuses(text, new Date(2026, 11, 19)), []);              // còn 11 ngày
  assert.deepEqual(statuses(text, new Date(2026, 11, 20)), ["canh_bao"]);    // còn 10 ngày
  assert.match(run(text, new Date(2026, 11, 30)).issues[0].reason, /HẾT HẠN HÔM NAY/);
  assert.deepEqual(statuses(text, new Date(2026, 11, 31)), []);              // đã qua
  assert.match(run(text, new Date(2026, 11, 31)).rows[0], /đã hết hạn 1 ngày trước/);
});

test("giờ trong ngày không làm lệch số ngày còn lại", () => {
  const text = "Tạm giam 02 tháng, từ ngày 01/11/2026 đến ngày 30/12/2026.";
  for (const [h, m] of [[0, 1], [23, 59]]) assert.match(run(text, new Date(2026, 11, 28, h, m)).rows[0], /còn 2 ngày/);
});

test("gia hạn phải nối tiếp thời hạn trước", () => {
  const first = "Tạm giam 02 tháng, từ ngày 01/01/2026 đến ngày 01/3/2026.\n";
  assert.deepEqual(statuses(first + "Gia hạn tạm giam 01 tháng, từ ngày 02/3/2026 đến ngày 31/3/2026."), []);
  const [gap] = run(first + "Gia hạn tạm giam 01 tháng, từ ngày 05/3/2026 đến ngày 03/4/2026.").issues;
  assert.match(gap.reason, /bị hở 3 ngày/);
  assert.deepEqual(gap.suggestions, ["02/3/2026"]);
  const [overlap] = run(first + "Gia hạn tạm giam 01 tháng, từ ngày 27/02/2026 đến ngày 28/3/2026.").issues;
  assert.match(overlap.reason, /chồng lên 3 ngày/);
});
