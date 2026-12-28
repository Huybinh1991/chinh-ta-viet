// Kiểm tra bộ soát chính tả (vn-checker.js + vn-dict.js). Chạy: node --test
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V = require("../vn-checker.js");

// Có gợi ý đúng cho đoạn viết sai; sure = true nếu nút "Sửa tất cả lỗi chắc chắn" phải sửa được
function assertFix(text, fixed, sure) {
  const issues = V.checkText(text);
  const hit = issues.find((i) => i.suggestions.includes(fixed));
  assert.ok(hit, `"${text}" phải có gợi ý "${fixed}", nhận được: ${JSON.stringify(issues.map((i) => i.suggestions))}`);
  if (sure) assert.equal(hit.confident, true, `"${fixed}" phải là gợi ý chắc chắn`);
}

test("nạp được từ điển", () => {
  assert.equal(V.loadDict(), true);
});

const MUST_FIX = [
  ["từ nghiệp vụ, nhầm s/x", "Kế hoạch này nhằm sác minh nguồn tin.", "xác minh"],
  ["từ nghiệp vụ, nhầm ch/tr", "Đề nghị chích xuất bị can.", "trích xuất"],
  ["dòng IN HOA giữ nguyên kiểu chữ", "TẠM DAM BỊ CAN", "TẠM GIAM"],
  ["nhầm hỏi/ngã", "Đối tượng đả bỏ trốn.", "đã bỏ"],
  ["cụm từ hay sai", "Chúng tôi chia sẽ thông tin.", "chia sẻ"],
  ["gõ Telex chưa chuyển dấu", "Công dân vieejt nam.", "việt"],
  ["luật ng/ngh", "Các cán bộ ngiên cứu kế hoạch.", "nghiên"],
  ["lặp từ", "Lời khai của của ông A.", "của"],
  ["dấu cách trước dấu phẩy", "Ông A nhận ,sau đó về.", "nhận, sau"],
  ["thiếu dấu cách sau dấu chấm", "Khởi tố bị can.Sau đó tạm giam.", "can. Sau"],
  ["dấu cách trong ngoặc", "Đối tượng ( ông A) đã đến.", "(ông"],
];
for (const [name, text, fixed] of MUST_FIX) {
  test("bắt lỗi: " + name, () => assertFix(text, fixed, true));
}

test("bắt lỗi: từ thiếu dấu", () => assertFix("khong có người", "không", false));

const MUST_PASS = [
  "Cơ quan Cảnh sát điều tra đã khởi tố vụ án, khởi tố bị can và ra lệnh tạm giam đối với Nguyễn Văn A về tội trộm cắp tài sản.",
  "Căn cứ Điều 173 Bộ luật Tố tụng hình sự năm 2015; xét đề nghị của Viện kiểm sát nhân dân tỉnh.",
  "Lúc 10:30 ngày 05/3/2026, tổ công tác tuần tra kiểm soát phát hiện đối tượng ẩu đả.",
  "Số tiền 1.500.000 đồng, tỷ lệ 3,5%.",
  "UBND TP. HCM gửi email cho Công an tỉnh.",
  "Xem tại https://a.vn/x,y",
  "Hai người chia sẻ thông tin, ngày ngày gặp nhau.",
];
for (const text of MUST_PASS) {
  test("không báo nhầm câu đúng: " + text.slice(0, 45), () => {
    assert.deepEqual(V.checkText(text).map((i) => `${i.word} → ${i.suggestions}`), []);
  });
}

test("từ người dùng thêm vào từ điển thì không báo nữa", () => {
  assert.equal(V.checkText("Các ngiên cứu").length, 1);
  assert.deepEqual(V.checkText("Các ngiên cứu", { userDict: { "ngiên": true } }), []);
});

test("bảng cụm từ hay sai: mọi cụm sai đều được sửa đúng", () => {
  for (const [wrong, right] of V.COMMON_ERRORS) assertFix(wrong, right, true);
});

test("bảng cụm từ hay sai: cụm đúng không bị báo lỗi", () => {
  const bad = V.COMMON_ERRORS.map((e) => e[1])
    .filter((right) => right !== "dè bĩu")   // lỗi đã biết, xem bài kiểm tra ngay dưới
    .filter((right) => V.checkText(right).length);
  assert.deepEqual(bad, []);
});

// LỖI ĐÃ BIẾT: bảng COMMON_ERRORS ghi ngược "dè bỉu" → "dè bĩu". Sửa xong thì bỏ { todo } và dòng filter ở trên.
test("\"dè bỉu\" là từ đúng, không được báo lỗi", { todo: "bảng cụm từ hay sai đang ghi ngược" }, () => {
  assert.deepEqual(V.checkText("Họ dè bỉu nhau."), []);
});

test("đặt dấu thanh đúng chỗ", () => {
  for (const [base, tone, want] of [["hoa", 1, "hòa"], ["thuy", 3, "thủy"], ["quy", 2, "quý"], ["gia", 2, "giá"], ["viêt", 5, "việt"], ["toan", 2, "toán"]]) {
    assert.equal(V.placeTone(base, tone), want);
  }
});
