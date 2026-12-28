// Kiểm tra phần nhắc theo điều đã dạy (memory-checker.js). Chạy: node --test
// Tên người trong tệp này là tên đặt ra để thử.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../memory-checker.js");

const NOTE = "Phó thủ trưởng Cơ quan Cảnh sát điều tra Đại tá Trần Văn Bình";
const run = (text, notes = [NOTE], opts) => M.check(text, notes, opts);
const fixes = (text, notes, opts) => run(text, notes, opts).map((i) => i.suggestions);

test("hiểu đúng họ tên, cấp bậc, chức vụ dù viết theo thứ tự nào", () => {
  for (const t of [NOTE, "Đại tá Trần Văn Bình là Phó thủ trưởng Cơ quan Cảnh sát điều tra",
    "Đại tá Trần Văn Bình, Phó thủ trưởng Cơ quan Cảnh sát điều tra", "Đại tá Trần Văn Bình Phó thủ trưởng Cơ quan Cảnh sát điều tra",
    "Phó thủ trưởng Cơ quan Cảnh sát điều tra, đồng chí Đại tá Trần Văn Bình"]) {
    assert.equal(M.describe(M.parse(t)), "Họ tên: Trần Văn Bình · Cấp bậc: Đại tá · Chức vụ: Phó thủ trưởng Cơ quan Cảnh sát điều tra", t);
  }
  assert.equal(M.parse("đại tá trần văn bình").person.name, "Trần Văn Bình");
  assert.equal(M.parse("Giám đốc Công an tỉnh Trần Văn Bình").person, null, "sau chữ tỉnh thì coi là địa danh");
  assert.equal(M.parse("Trưởng phòng Tham mưu Trần Văn Bình").person.name, "Trần Văn Bình");
  assert.equal(M.parse("Công an Thành phố Hồ Chí Minh").person, null);
});

const WRONG = [
  ["sai cấp bậc", "Giao Thượng tá Trần Văn Bình chỉ đạo.", "Đại tá Trần Văn Bình"],
  ["sai chức vụ đứng trước", "Thủ trưởng Cơ quan Cảnh sát điều tra Đại tá Trần Văn Bình ký.", "Phó thủ trưởng Cơ quan Cảnh sát điều tra Đại tá Trần Văn Bình"],
  ["sai chức vụ đứng sau", "Đại tá Trần Văn Bình, Thủ trưởng Cơ quan CSĐT, ký.", "Trần Văn Bình, Phó thủ trưởng"],
  ["sai tên cơ quan", "Đại tá Trần Văn Bình - Phó Thủ trưởng Cơ quan An ninh điều tra", "Trần Văn Bình - Phó Thủ trưởng Cơ quan Cảnh sát điều tra"],
  ["sai dấu họ tên", "Đại tá Trần Văn Bính đã ký.", "Trần Văn Bình"],
  ["sai một chữ cái, đúng cấp bậc", "Đại tá Trần Văn Bìn đã ký.", "Trần Văn Bình"],
  ["chữ IN HOA", "THƯỢNG TÁ TRẦN VĂN BÌNH", "ĐẠI TÁ TRẦN VĂN BÌNH"],
  ["sai cả cấp bậc và chức vụ", "Trưởng phòng Tham mưu Trung tá Trần Văn Bình", "Phó thủ trưởng Cơ quan Cảnh sát điều tra Đại tá Trần Văn Bình"],
];
for (const [name, text, fixed] of WRONG) test("nhắc: " + name, () => assert.deepEqual(fixes(text), [[fixed]]));

for (const text of [
  "Phó Thủ trưởng Cơ quan Cảnh sát điều tra, Đại tá Trần Văn Bình",
  "Đại tá Trần Văn Bình - Phó Thủ trưởng Cơ quan CSĐT Công an tỉnh",
  "Phó Thủ trưởng CQCSĐT Đại tá Trần Văn Bình",
  "Đồng chí Trần Văn Bình, Phó Thủ trưởng ký quyết định",
  "Thủ trưởng Cơ quan Cảnh sát điều tra giao Đại tá Trần Văn Bình thực hiện.",
  "Thủ trưởng Cơ quan Cảnh sát điều tra và Đại tá Trần Văn Bình",
  "Đại tá Trần Văn Bình, Thủ trưởng các đơn vị chịu trách nhiệm thi hành.",
  "Phó Thủ trưởng Cơ quan Cảnh sát điều tra Thượng tá Lê Thị Hoa",
  "Bà Trần Vân Bích có mặt.",
  "KT. THỦ TRƯỞNG\rPHÓ THỦ TRƯỞNG\r\r(Đã ký)\r\rĐại tá Trần Văn Bình",
]) test("không nhắc nhầm: " + text.slice(0, 60), () => assert.deepEqual(run(text), []));

test("chữ ký ghi sai chức vụ ở dòng trên: nhắc nhưng không tự sửa", () => {
  const [i, ...rest] = run("THỦ TRƯỞNG\r\r\rĐại tá Trần Văn Bình");
  assert.equal(rest.length, 0);
  assert.match(i.reason, /Phó thủ trưởng/);
  assert.deepEqual(i.suggestions, []);
});

test("bấm sửa không làm hỏng chỗ đang viết đúng", () => {
  const wrong = "Thủ trưởng Cơ quan Cảnh sát điều tra Đại tá Trần Văn Bình";
  const good = "Phó " + wrong;
  const [i] = run(good + ".\rHôm nay " + wrong + " ký.");
  assert.equal(i.search, "nay " + wrong);
  assert.deepEqual(i.suggestions, ["nay Phó thủ trưởng Cơ quan Cảnh sát điều tra Đại tá Trần Văn Bình"]);
  // Chỗ đúng nằm ngoài đoạn đang chọn và không phân biệt được: chỉ nhắc
  assert.deepEqual(fixes(wrong, [NOTE], { full: good + "\r" + wrong }), [[]]);
});

test("cụm từ: nhắc khi sai dấu, bỏ qua hoa/thường và hòa/hoà", () => {
  const n = ["Công an phường Xuân Hòa"];
  assert.deepEqual(fixes("Công an phường Xuân Hóa", n), [["Công an phường Xuân Hòa"]]);
  assert.deepEqual(run("CÔNG AN PHƯỜNG XUÂN HOÀ", n), []);
  assert.deepEqual(run("Công an phường 2", ["Công an phường 1"]), []);
});

test("hai người tên gần giống nhau cùng được dạy thì không nhắc lẫn", () => {
  assert.deepEqual(run("Đại tá Trần Văn Bình và Đại tá Trần Văn Bính", [NOTE, "Đại tá Trần Văn Bính"]), []);
});

test("dạy lại cùng một người thì thay điều cũ", () => {
  const r = M.add([NOTE, "Công an phường Xuân Hòa"], "Thiếu tướng Trần Văn Bình");
  assert.deepEqual(r.notes, ["Công an phường Xuân Hòa", "Thiếu tướng Trần Văn Bình"]);
  assert.deepEqual(r.replaced, [NOTE]);
});
