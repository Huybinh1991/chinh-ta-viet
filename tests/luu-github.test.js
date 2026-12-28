// Kiểm tra phần lưu điều đã dạy lên GitHub (github-memory.js), dùng GitHub giả. Chạy: node --test
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../github-memory.js");
const M = require("../memory-checker.js");

const A = "Đại tá Trần Văn Bình", A2 = "Thiếu tướng Trần Văn Bình", B = "Công an phường Xuân Hòa";
const encode = (notes) => Buffer.from(JSON.stringify({ dieu_da_day: notes })).toString("base64").replace(/(.{60})/g, "$1\n");

// GitHub giả: giữ một tệp, mỗi lần ghi phải kèm đúng sha
function fake({ notes = null, isPrivate = true, status = 200, beforePut, canWrite = true } = {}) {
  const s = { notes, sha: 1, puts: 0 };
  s.request = async (method, url, token, body) => {
    assert.equal(token, "ma");
    if (status !== 200) return { status, data: null };
    if (!url.includes("/contents/")) return { status: 200, data: { private: isPrivate } };
    if (method === "GET") return s.raw ? { status: 200, data: { content: s.raw, sha: "1" } }
      : s.notes ? { status: 200, data: { content: encode(s.notes), sha: String(s.sha) } } : { status: 404, data: null };
    s.puts++;
    if (!canWrite) return { status: 403, data: null };
    if (beforePut) { beforePut(s); beforePut = null; }
    if ((body.sha || "") !== (s.notes ? String(s.sha) : "")) return { status: 409, data: null };
    s.notes = JSON.parse(Buffer.from(body.content, "base64").toString("utf8")).dieu_da_day;
    s.sha++;
    return { status: 200, data: {} };
  };
  return s;
}
const raw = (gh, ops, cached = []) => G.sync({ repo: "a/b", token: "ma", ops, cached, add: M.add, request: gh.request });
const sync = async (...a) => (await raw(...a)).notes;

test("lưu lần đầu vào kho trống, giữ đúng dấu tiếng Việt", async () => {
  const gh = fake();
  assert.deepEqual(await sync(gh, [{ op: "add", text: A }]), [A]);
  assert.deepEqual(gh.notes, [A]);
});

test("không có thay đổi thì chỉ đọc về, không ghi", async () => {
  const gh = fake({ notes: [A, B] });
  assert.deepEqual(await sync(gh, [], [B]), [A, B]);
  assert.equal(gh.puts, 0);
});

test("máy khác vừa lưu xen vào: giữ cả hai thay đổi", async () => {
  const gh = fake({ notes: [], beforePut: (s) => { s.notes = [B]; s.sha++; } });
  assert.deepEqual(await sync(gh, [{ op: "add", text: A }]), [B, A]);
  assert.deepEqual(gh.notes, [B, A]);
});

test("dạy lại thì thay, xóa thì mất, nối kho lần đầu không đè điều đã có", async () => {
  assert.deepEqual(await sync(fake({ notes: [A, B] }), [{ op: "add", text: A2 }, { op: "del", text: B }]), [A2]);
  assert.deepEqual(await sync(fake({ notes: [A2] }), [{ op: "new", text: A }, { op: "new", text: B }]), [A2, B]);
});

test("tệp trên GitHub bị xóa: tạo lại từ bản trên máy", async () => {
  const gh = fake();
  assert.deepEqual(await sync(gh, [], [A]), [A]);
  assert.deepEqual(gh.notes, [A]);
});

test("kho công khai, mã sai, tệp hỏng: báo lỗi và không ghi", async () => {
  const add = [{ op: "add", text: A }];
  const pub = fake({ notes: [], isPrivate: false });
  await assert.rejects(sync(pub, add), /công khai/);
  await assert.rejects(sync(fake({ status: 401 }), add), /hết hạn/);
  await assert.rejects(sync(fake({ status: 404 }), add, [A]), /tên kho/);
  const broken = fake({ notes: [] });
  broken.raw = Buffer.from("{hỏng").toString("base64");
  await assert.rejects(sync(broken, add), /bị hỏng/);
  assert.equal(pub.puts + broken.puts, 0);
});

test("nhận tên kho dạng ngắn hoặc cả đường link", () => {
  for (const s of ["a/b-c", " https://github.com/a/b-c ", "https://github.com/a/b-c.git", "https://github.com/a/b-c/"]) assert.equal(G.cleanRepo(s), "a/b-c");
  for (const s of ["", "b", "a/b/c", "a/b?x"]) assert.equal(G.cleanRepo(s), "");
});

test("mã chỉ xem: vẫn nhận điều đã dạy, điều tự dạy không lên GitHub", async () => {
  const gh = fake({ notes: [A], canWrite: false });
  assert.deepEqual(await raw(gh, []), { notes: [A], readOnly: false });
  assert.deepEqual(await raw(gh, [{ op: "add", text: B }]), { notes: [A, B], readOnly: true });
  assert.deepEqual(gh.notes, [A]);
});
