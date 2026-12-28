/*
 * github-memory.js — Lưu những điều đã dạy vào một tệp trong kho GitHub riêng tư của người dùng
 *
 * Kho phải là kho riêng tư vì điều đã dạy thường có họ tên, chức vụ. Kho công khai thì từ chối lưu.
 * Chủ kho cấp cho từng người một mã chỉ xem: máy đó nhận điều đã dạy nhưng không sửa được kho.
 * Thay đổi được ghi thành từng việc (thêm, xóa) rồi áp lên bản mới nhất trên GitHub, nên nhiều máy dùng chung không đè lên nhau.
 */
(function (root) {
  "use strict";

  var FILE = "ghi-nho.json", API = "https://api.github.com/repos/", MAX_TRY = 3;

  function toBase64(s) { return btoa(unescape(encodeURIComponent(s))); }
  function fromBase64(s) { return decodeURIComponent(escape(atob(String(s).replace(/\s/g, "")))); }

  // Nhận "chủ/kho" hoặc cả đường link GitHub -> "chủ/kho", sai thì ""
  function cleanRepo(s) {
    s = String(s || "").replace(/\s/g, "").replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/(\.git)?\/*$/, "");
    return /^[A-Za-z0-9\-]+\/[A-Za-z0-9._\-]+$/.test(s) ? s : "";
  }

  function fail(msg) { throw new Error(msg); }
  function explain(status) {
    if (status === 0) return "Không kết nối được tới GitHub. Kiểm tra mạng Internet.";
    if (status === 401) return "Mã truy cập GitHub không đúng hoặc đã hết hạn. Hãy tạo mã mới rồi dán lại trong Cài đặt.";
    if (status === 404) return "Không mở được kho trên GitHub. Kiểm tra tên kho, và khi tạo mã truy cập phải chọn đúng kho đó.";
    if (status === 403) return "GitHub từ chối. Có thể mã truy cập thiếu quyền \"Contents\", hoặc đã gọi quá nhiều lần. Hãy thử lại sau.";
    return "GitHub báo lỗi (mã " + status + "). Hãy thử lại sau.";
  }

  // ops: [{ op: "add" | "new" | "del", text }]; "new" chỉ thêm khi chưa có điều nào về cùng người đó
  function applyOps(notes, ops, add) {
    ops.forEach(function (o) {
      if (o.op === "del") { notes = notes.filter(function (n) { return n !== o.text; }); return; }
      var r = add(notes, o.text);
      if (o.op === "new" && r.replaced.length) return;
      if (notes.indexOf(o.text) < 0) notes = r.notes;
    });
    return notes;
  }

  function parseFile(text) {
    var data = null;
    try { data = JSON.parse(text); } catch (e) { data = null; }
    if (!data || !Array.isArray(data.dieu_da_day)) fail("Tệp " + FILE + " trên GitHub bị hỏng nên chưa lưu gì thêm. Hãy mở kho, sửa hoặc xóa tệp đó.");
    return data.dieu_da_day.filter(function (x) { return typeof x === "string" && x; });
  }

  // o: { repo, token, ops, cached, add, request(method, url, token, body) -> Promise({ status, data }) }
  // Trả về { notes: danh sách mới nhất kèm các thay đổi, readOnly: true nếu mã chỉ được xem nên thay đổi chưa lên GitHub }
  function sync(o) {
    var base = API + o.repo, tries = 0;
    function url(path) { return base + path + "?t=" + new Date().getTime(); }   // tránh đọc bản cũ trong bộ nhớ đệm
    function round() {
      return o.request("GET", url("/contents/" + FILE), o.token).then(function (res) {
        if (res.status !== 200 && res.status !== 404) fail(explain(res.status));
        var missing = res.status === 404;
        var before = missing ? [] : parseFile(fromBase64(res.data.content));
        var after = applyOps(missing ? o.cached : before, o.ops, o.add);
        if (JSON.stringify(after) === JSON.stringify(before)) return { notes: after, readOnly: false };
        var body = { message: "Cập nhật điều đã dạy", content: toBase64(JSON.stringify({ dieu_da_day: after }, null, 2) + "\n") };
        if (!missing) body.sha = res.data.sha;
        return o.request("PUT", base + "/contents/" + FILE, o.token, body).then(function (put) {
          if (put.status === 200 || put.status === 201) return { notes: after, readOnly: false };
          if (put.status === 403 || put.status === 404) return { notes: after, readOnly: true };
          // Máy khác vừa lưu xen vào: đọc lại bản mới rồi áp thay đổi lên đó
          if ((put.status === 409 || put.status === 422) && ++tries < MAX_TRY) return round();
          fail(explain(put.status));
        });
      });
    }
    return o.request("GET", url(""), o.token).then(function (res) {
      if (res.status !== 200) fail(explain(res.status));
      if (res.data.private !== true) fail("Kho " + o.repo + " đang công khai, ai cũng đọc được họ tên và chức vụ lưu ở đó. Hãy dùng kho riêng tư (Private).");
      return round();
    });
  }

  var api = { FILE: FILE, cleanRepo: cleanRepo, applyOps: applyOps, sync: sync };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GithubMemory = api;
})(this);
