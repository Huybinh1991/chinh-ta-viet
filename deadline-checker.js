/*
 * deadline-checker.js — Kiểm tra thời hạn tố tụng hình sự trong văn bản (chạy offline, miễn phí)
 *
 * Tìm các câu nói về tạm giữ, gia hạn tạm giữ, tạm giam, gia hạn tạm giam, thời hạn điều tra, gia hạn điều tra;
 * đọc số ngày/tháng và mốc "từ ngày ... đến ngày ..." rồi kiểm tra:
 *   1. Số ngày giữa hai mốc có khớp thời hạn ghi trong câu không (01 tháng = 30 ngày, Điều 134 BLTTHS 2015).
 *   2. Thời hạn có vượt mức tối đa theo loại tội không (Điều 118, 172, 173 BLTTHS 2015).
 *   3. Thời hạn đã hết hoặc sắp hết so với hôm nay.
 * Bảng mức tối đa bên dưới theo BLTTHS 2015 (sửa đổi 2021, 2025) — nên đối chiếu khi luật thay đổi.
 */
(function (root) {
  "use strict";

  function nfc(s) {
    s = String(s == null ? "" : s);
    return s.normalize ? s.normalize("NFC") : s;
  }
  var DAY = 86400000;

  // Loại thời hạn (thứ tự: cụm dài trước)
  var KINDS = [
    { key: "giaHanTamGiu", re: /gia hạn (?:thời hạn )?tạm giữ/gi, name: "Gia hạn tạm giữ" },
    { key: "giaHanTamGiam", re: /gia hạn (?:thời hạn )?tạm giam/gi, name: "Gia hạn tạm giam" },
    { key: "giaHanDieuTra", re: /gia hạn (?:thời hạn )?điều tra/gi, name: "Gia hạn điều tra" },
    { key: "tamGiu", re: /tạm giữ/gi, name: "Tạm giữ" },
    { key: "tamGiam", re: /tạm giam/gi, name: "Tạm giam" },
    { key: "dieuTra", re: /thời hạn điều tra/gi, name: "Thời hạn điều tra" }
  ];
  // Mức tối đa (ngày) cho MỘT lần: it = ít nghiêm trọng, nt = nghiêm trọng, rnt = rất nghiêm trọng, dbnt = đặc biệt nghiêm trọng
  var LIMITS = {
    tamGiu: { all: 3, law: "khoản 1 Điều 118 BLTTHS: tạm giữ không quá 03 ngày" },
    giaHanTamGiu: { all: 3, law: "khoản 2 Điều 118 BLTTHS: mỗi lần gia hạn tạm giữ không quá 03 ngày" },
    tamGiam: { it: 60, nt: 90, rnt: 120, dbnt: 120, law: "khoản 1 Điều 173 BLTTHS: tạm giam để điều tra không quá 02 tháng (ít nghiêm trọng), 03 tháng (nghiêm trọng), 04 tháng (rất nghiêm trọng, đặc biệt nghiêm trọng)" },
    giaHanTamGiam: { it: 30, nt: 60, rnt: 90, dbnt: 120, law: "khoản 2 Điều 173 BLTTHS: gia hạn tạm giam không quá 01 tháng (ít nghiêm trọng), 02 tháng (nghiêm trọng), 03 tháng (rất nghiêm trọng), mỗi lần 04 tháng (đặc biệt nghiêm trọng)" },
    dieuTra: { it: 60, nt: 90, rnt: 120, dbnt: 120, law: "khoản 1 Điều 172 BLTTHS: thời hạn điều tra không quá 02 tháng (ít nghiêm trọng), 03 tháng (nghiêm trọng), 04 tháng (rất nghiêm trọng, đặc biệt nghiêm trọng)" }
  };
  var CAT_NAME = { it: "ít nghiêm trọng", nt: "nghiêm trọng", rnt: "rất nghiêm trọng", dbnt: "đặc biệt nghiêm trọng" };
  var NUMWORD = { "một": 1, "hai": 2, "ba": 3, "bốn": 4, "năm": 5, "sáu": 6, "bảy": 7, "tám": 8, "chín": 9, "mười": 10 };

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function fmt(d) { return pad2(d.getUTCDate()) + "/" + pad2(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear(); }
  function utc(y, m, d) { return new Date(Date.UTC(y, m - 1, d)); }
  function addDays(d, n) { return new Date(d.getTime() + n * DAY); }
  function diffDays(a, b) { return Math.round((b.getTime() - a.getTime()) / DAY); }

  // Các mốc ngày trong đoạn, kèm vị trí và kiểu viết
  function findDates(t) {
    var out = [], m;
    var re1 = /ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/gi;
    var re2 = /(^|[^\d\/.\-])(\d{1,2})([\/.\-])(\d{1,2})\3(\d{4})(?!\d)/g;
    function add(dd, mm, yy, start, end, style) {
      var d = +dd, mo = +mm, y = +yy;
      if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return;
      var dt = utc(y, mo, d);
      if (dt.getUTCDate() !== d) return;
      out.push({ d: dt, start: start, end: end, style: style });
    }
    while ((m = re1.exec(t)) !== null) {
      add(m[1], m[2], m[3], m.index, m.index + m[0].length, { words: true, padD: m[1].length === 2, padM: m[2].length === 2 });
    }
    while ((m = re2.exec(t)) !== null) {
      var s = m.index + m[1].length;
      add(m[2], m[4], m[5], s, s + m[0].length - m[1].length, { sep: m[3], padD: m[2].length === 2, padM: m[4].length === 2 });
    }
    out.sort(function (a, b) { return a.start - b.start; });
    return out.filter(function (x, i) { return !i || x.start >= out[i - 1].end; });
  }
  function fmtLike(d, style) {
    var dd = style.padD ? pad2(d.getUTCDate()) : String(d.getUTCDate());
    var mm = style.padM ? pad2(d.getUTCMonth() + 1) : String(d.getUTCMonth() + 1);
    if (style.words) return "ngày " + dd + " tháng " + mm + " năm " + d.getUTCFullYear();
    return dd + style.sep + mm + style.sep + d.getUTCFullYear();
  }

  // Loại tội được nêu trong văn bản (chỉ nhận khi văn bản nêu đúng một loại)
  function crimeCategory(text) {
    var lower = text.toLowerCase(), found = {};
    if (/đặc biệt nghiêm trọng/.test(lower)) found.dbnt = 1;
    if (/rất nghiêm trọng/.test(lower)) found.rnt = 1;
    if (/ít nghiêm trọng/.test(lower)) found.it = 1;
    if (/(^|[^tcặh])\s*nghiêm trọng/.test(lower.replace(/(đặc biệt|rất|ít) nghiêm trọng/g, ""))) found.nt = 1;
    var keys = Object.keys(found);
    return keys.length === 1 ? keys[0] : null;
  }

  // Thời hạn ghi trong câu: "02 tháng", "03 (ba) ngày", "hai tháng"
  function findDuration(t) {
    var m = /(\d{1,3})\s*(?:\([^)]{1,15}\)\s*)?(ngày|tháng)(?!\s*\d)/i.exec(t);
    var m2 = /(?:^|[^\wÀ-ỹ])(một|hai|ba|bốn|sáu|bảy|tám|chín|mười)\s+(ngày|tháng)(?!\s*\d)/i.exec(t);
    var pick = m && (!m2 || m.index <= m2.index) ? { n: +m[1], unit: m[2].toLowerCase(), at: m.index, text: m[0] } :
      (m2 ? { n: NUMWORD[m2[1].toLowerCase()], unit: m2[2].toLowerCase(), at: m2.index, text: m2[0] } : null);
    if (!pick || !pick.n) return null;
    pick.days = pick.unit === "tháng" ? pick.n * 30 : pick.n;
    return pick;
  }

  function check(text, opts) {
    opts = opts || {};
    text = nfc(text);
    var today = opts.today || new Date();
    today = utc(today.getFullYear(), today.getMonth() + 1, today.getDate());
    var cat = opts.category || crimeCategory(text);
    var issues = [], events = [];
    var paras = text.split(/\r\n|\r|\n|\u000b/), offset = 0;

    function add(status, span, reason, suggestions, at) {
      if (!span || span.length > 250) span = "";
      for (var i = 0; i < issues.length; i++) if (issues[i].search === span && issues[i].reason === reason) return;
      issues.push({ kind: "deadline", status: status, display: span || "(thời hạn trong văn bản)", search: span || null,
        reason: reason, suggestions: suggestions || [], pos: at });
    }

    paras.forEach(function (p) {
      var base = offset;
      offset += p.length + 1;
      if (!/tạm giữ|tạm giam|điều tra/i.test(p)) return;
      // Ẩn các mốc ngày để không nhầm "05 tháng 3" là thời hạn 05 tháng
      var dates = findDates(p), masked = p;
      dates.forEach(function (d) { masked = masked.slice(0, d.start) + new Array(d.end - d.start + 1).join("#") + masked.slice(d.end); });
      // Vị trí các từ khóa
      var hits = [];
      KINDS.forEach(function (k) {
        k.re.lastIndex = 0;
        var m;
        while ((m = k.re.exec(masked)) !== null) {
          var dup = hits.some(function (h) { return m.index >= h.at && m.index < h.at + h.len; });
          if (!dup) hits.push({ kind: k, at: m.index, len: m[0].length });
        }
      });
      hits.sort(function (a, b) { return a.at - b.at; });
      hits.forEach(function (h, i) {
        var stop = i + 1 < hits.length ? hits[i + 1].at : masked.length;
        stop = Math.min(stop, h.at + 260);
        var win = masked.slice(h.at, stop);
        var dur = findDuration(win);
        var ds = dates.filter(function (d) { return d.start >= h.at && d.start < stop; });
        if (!dur && ds.length < 2) return;
        var start = null, end = null;
        ds.forEach(function (d) {
          var before = p.slice(Math.max(h.at, d.start - 25), d.start).toLowerCase();
          if (/đến( hết)?( ngày)?\s*$/.test(before)) { if (!end) end = d; }
          else if (/(từ|kể từ|bắt đầu)( ngày)?\s*$/.test(before)) { if (!start) start = d; }
        });
        if (!start && !end && ds.length >= 2) { start = ds[0]; end = ds[1]; }
        var spanStart = h.at, spanEnd = Math.max(dur ? h.at + dur.at + dur.text.length : 0, end ? end.end : 0, start ? start.end : 0, h.at + h.len);
        var span = p.slice(spanStart, spanEnd);
        var ev = { kind: h.kind, dur: dur, start: start, end: end, span: span, pos: base + spanStart };
        events.push(ev);
        checkEvent(ev, p);
      });
    });

    function checkEvent(ev, p) {
      var k = ev.kind.key, name = ev.kind.name, dur = ev.dur;
      // 1. Số ngày giữa hai mốc
      if (dur && ev.start && ev.end) {
        var exc = diffDays(ev.start.d, ev.end.d), inc = exc + 1;
        var durText = dur.n + " " + dur.unit + (dur.unit === "tháng" ? " = " + dur.days + " ngày" : "");
        if (inc === dur.days || exc === dur.days) {
          ev.ok = true;
        } else {
          var correct = addDays(ev.start.d, dur.days - 1);
          var gap = Math.min(Math.abs(inc - dur.days), Math.abs(exc - dur.days));
          var endText = p.slice(ev.end.start, ev.end.end);
          add(gap >= 2 ? "sai" : "canh_bao", endText,
            name + " " + durText + " (01 tháng = 30 ngày, Điều 134 BLTTHS) nhưng từ " + fmt(ev.start.d) + " đến " + fmt(ev.end.d) +
            " là " + inc + " ngày (tính cả ngày đầu và ngày cuối). Nếu bắt đầu " + fmt(ev.start.d) + " thì ngày thứ " + dur.days + " là " + fmt(correct) + ".",
            [fmtLike(correct, ev.end.style)], ev.pos);
        }
      }
      // 2. Vượt mức tối đa
      var lim = LIMITS[k], days = dur ? dur.days : (ev.start && ev.end ? diffDays(ev.start.d, ev.end.d) + 1 : 0);
      if (lim && days) {
        var max = lim.all || (cat ? lim[cat] : null);
        if (max && days > max) {
          add("sai", ev.span, name + " " + days + " ngày vượt mức tối đa " + max + " ngày" + (cat && !lim.all ? " đối với tội " + CAT_NAME[cat] : "") + " (" + lim.law + ").", [], ev.pos);
        } else if (!max) {
          var top = Math.max(lim.it, lim.nt, lim.rnt, lim.dbnt);
          if (days > top) add("sai", ev.span, name + " " + days + " ngày vượt mức tối đa của mọi loại tội (" + lim.law + ").", [], ev.pos);
          else if (days > lim.it) add("luu_y", ev.span, "Chưa xác định được loại tội trong văn bản. " + name + " " + days + " ngày chỉ hợp lệ nếu là tội từ " +
            (days > lim.nt ? "rất nghiêm trọng" : "nghiêm trọng") + " trở lên (" + lim.law + ").", [], ev.pos);
        }
      }
      // 3. Hết hạn / sắp hết hạn so với hôm nay
      var endDate = ev.end ? ev.end.d : (ev.start && dur ? addDays(ev.start.d, dur.days - 1) : null);
      if (endDate) {
        ev.endDate = endDate;
        var left = diffDays(today, endDate);
        ev.left = left;
        var spanEnd = ev.end ? p.slice(ev.end.start, ev.end.end) : ev.span;
        if (left >= 0 && left <= 10) {
          var todo = k === "dieuTra" || k === "giaHanDieuTra"
            ? " Nếu cần gia hạn điều tra, Cơ quan điều tra phải đề nghị Viện kiểm sát chậm nhất 10 ngày trước khi hết hạn (khoản 2 Điều 172 BLTTHS)."
            : " Cần chuẩn bị gia hạn, thay đổi hoặc hủy bỏ biện pháp kịp thời.";
          add("canh_bao", spanEnd, name + " hết hạn ngày " + fmt(endDate) + " — " + (left === 0 ? "HẾT HẠN HÔM NAY" : "chỉ còn " + left + " ngày") + "." + todo, [], ev.pos);
        }
      }
      // 4. Gia hạn phải nối tiếp ngay sau thời hạn trước đó
      var prevKey = { giaHanTamGiam: "tamGiam", giaHanTamGiu: "tamGiu", giaHanDieuTra: "dieuTra" }[k];
      if (prevKey && ev.start) {
        var prev = null;
        for (var i = events.length - 2; i >= 0; i--) {
          if (events[i].endDate && (events[i].kind.key === prevKey || events[i].kind.key === k)) { prev = events[i]; break; }
        }
        if (prev) {
          var expect = addDays(prev.endDate, 1), gap2 = diffDays(expect, ev.start.d);
          if (gap2 !== 0) {
            add(Math.abs(gap2) >= 2 ? "sai" : "canh_bao", p.slice(ev.start.start, ev.start.end),
              name + " bắt đầu " + fmt(ev.start.d) + " nhưng thời hạn trước kết thúc " + fmt(prev.endDate) +
              (gap2 > 0 ? " — bị hở " + gap2 + " ngày không có căn cứ giam giữ." : " — chồng lên " + (-gap2) + " ngày.") +
              " Gia hạn thường tính nối tiếp từ ngày " + fmt(expect) + ".", [fmtLike(expect, ev.start.style)], ev.pos);
          }
        }
      }
    }

    var rows = events.map(function (ev) {
      var r = ev.kind.name;
      if (ev.dur) r += " " + ev.dur.n + " " + ev.dur.unit;
      if (ev.start) r += ", từ " + fmt(ev.start.d);
      if (ev.endDate) r += " đến " + fmt(ev.endDate);
      if (ev.start && ev.endDate) r += " (" + (diffDays(ev.start.d, ev.endDate) + 1) + " ngày)";
      if (typeof ev.left === "number") r += ev.left < 0 ? " — đã hết hạn " + (-ev.left) + " ngày trước" : (ev.left === 0 ? " — hết hạn hôm nay" : " — còn " + ev.left + " ngày");
      return r;
    });
    return { issues: issues, rows: rows, category: cat ? CAT_NAME[cat] : "" };
  }

  var api = { check: check, findDates: findDates, crimeCategory: crimeCategory, LIMITS: LIMITS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DeadlineChecker = api;
})(this);
