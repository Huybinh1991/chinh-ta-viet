// Kiểm tra phần soát thể thức (format-checker.js). Chạy: node --test
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../format-checker.js");

const GOOD = [
  "CÔNG AN TỈNH A", "PHÒNG CẢNH SÁT HÌNH SỰ", "Số: 05/QĐ-PC02",
  "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", "Độc lập - Tự do - Hạnh phúc", "Hà Nội, ngày 05 tháng 3 năm 2026",
  "QUYẾT ĐỊNH", "Về việc thành lập tổ công tác",
  "TRƯỞNG PHÒNG CẢNH SÁT HÌNH SỰ",
  "Căn cứ Bộ luật Tố tụng hình sự năm 2015;", "Theo đề nghị của Đội trưởng Đội 1.",
  "QUYẾT ĐỊNH:", "Điều 1. Thành lập tổ công tác.",
  "Nơi nhận:", "- Như Điều 1;", "- Lưu: VT, PC02.",
  "TRƯỞNG PHÒNG", "Nguyễn Văn A",
];
const paras = (lines) => lines.map((text) => ({ text, inTable: false }));
// Thay một dòng của văn bản mẫu rồi soát
const checkWith = (from, to) => {
  assert.ok(GOOD.includes(from));
  return F.check(paras(GOOD.map((l) => (l === from ? to : l))));
};

test("văn bản mẫu đúng thể thức thì không báo lỗi", () => {
  assert.deepEqual(F.check(paras(GOOD)), []);
});

test("nhận diện đúng các thành phần", () => {
  assert.deepEqual(F.classify(paras(GOOD)), [
    "chuquan", "coquan", "so", "quochieu", "tieungu", "diadanh", "tenloai", "trichyeu", "thamquyen",
    "cancu", "cancu", "label", "dieu", "noinhan", "noinhan_item", "noinhan_item", "ky_quyen", "ky_ten",
  ]);
});

const CASES = [
  ["Quốc hiệu sai dấu", GOOD[3], "CỘNG HÒA XÃ HỘI CHỦ NGHỈA VIỆT NAM", "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM"],
  ["Tiêu ngữ thiếu cách chữ", GOOD[4], "Độc lập-Tự do-Hạnh phúc", "Độc lập - Tự do - Hạnh phúc"],
  ["số văn bản thiếu số 0", GOOD[2], "Số: 5/QĐ-PC02", "Số: 05/"],
  ["ngày thiếu số 0", GOOD[5], "Hà Nội, ngày 5 tháng 3 năm 2026", "ngày 05 tháng 3 năm 2026"],
  ["tháng thừa số 0", GOOD[5], "Hà Nội, ngày 05 tháng 03 năm 2026", "ngày 05 tháng 3 năm 2026"],
  ["căn cứ cuối thiếu dấu chấm", GOOD[10], "Theo đề nghị của Đội trưởng Đội 1;", "Theo đề nghị của Đội trưởng Đội 1."],
  ["nơi nhận thiếu dấu chấm phẩy", GOOD[14], "- Như Điều 1", "- Như Điều 1;"],
];
for (const [name, from, to, fixed] of CASES) {
  test("bắt lỗi: " + name, () => {
    assert.deepEqual(checkWith(from, to).map((i) => i.suggestions), [[fixed]]);
  });
}
