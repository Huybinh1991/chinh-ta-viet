/*
 * memory-checker.js — So văn bản với những điều người dùng đã dạy (chạy offline, miễn phí)
 *
 * Mỗi điều đã dạy là một câu ngắn, ví dụ "Phó Thủ trưởng Cơ quan Cảnh sát điều tra Đại tá Nguyễn Văn A".
 * Máy tách câu đó thành họ tên, cấp bậc, chức vụ rồi báo khi văn bản:
 *   - ghi sai cấp bậc hoặc chức vụ của đúng người đó
 *   - viết sai dấu, sai một chữ trong họ tên
 *   - viết sai dấu một cụm từ đã dạy (khi câu không có tên người)
 * Khác nhau về chữ hoa/thường, chữ viết tắt quen thuộc (CSĐT, CQCSĐT...), cách đặt dấu (hòa/hoà) không tính là sai.
 */
(function (root) {
  "use strict";

  function nfc(s) { s = String(s == null ? "" : s); return s.normalize ? s.normalize("NFC") : s; }
  function words(s) { return s.split(" "); }

  var WORD_RE = /[0-9A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F\u01A0\u01A1\u01AF\u01B0\u0300-\u036F\u1EA0-\u1EF9]+/g;
  var TONES = /[\u0300\u0301\u0303\u0309\u0323]/g;

  // Khóa so sánh: chữ thường, dấu thanh đưa về cuối để "hòa" = "hoà"
  function keyOf(w) {
    w = w.toLowerCase();
    if (!w.normalize) return w;
    var d = w.normalize("NFD"), t = d.match(TONES);
    return d.replace(TONES, "") + (t ? t.join("") : "");
  }
  function bare(k) { return (k.normalize ? k.normalize("NFD") : k).replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d"); }
  function keys(s) { return words(s).map(keyOf).join(" "); }
  function set(list) { var o = {}; list.forEach(function (x) { o[keys(x)] = x; }); return o; }

  var RANKS = set(["Đại tướng", "Thượng tướng", "Trung tướng", "Thiếu tướng", "Đại tá", "Thượng tá", "Trung tá", "Thiếu tá",
    "Đại úy", "Thượng úy", "Trung úy", "Thiếu úy", "Thượng sĩ", "Trung sĩ", "Hạ sĩ", "Thượng sỹ", "Trung sỹ", "Hạ sỹ"]);
  // Chức vụ: có thể đứng sau chữ "Phó". Xếp cụm dài trước để không nhận nhầm phần đuôi.
  var HEADS = ["trưởng công an", "thủ trưởng", "tổng giám đốc", "giám đốc", "cục trưởng", "vụ trưởng", "viện trưởng", "trưởng phòng",
    "đội trưởng", "trưởng ban", "trưởng trạm", "trạm trưởng", "trại trưởng", "hiệu trưởng", "tổ trưởng", "chi cục trưởng", "tổng cục trưởng",
    "tư lệnh", "chính ủy", "bộ trưởng", "thứ trưởng", "chánh án", "chánh văn phòng", "chánh thanh tra", "chủ tịch", "bí thư",
    "điều tra viên", "kiểm sát viên", "thẩm phán", "cán bộ điều tra"
  ].map(function (h) { return words(h).map(keyOf); }).sort(function (a, b) { return b.length - a.length; });
  var DEPUTY = keyOf("phó");
  var FORMER = set(["nguyên", "cựu"]);
  var HONORIFICS = set(["ông", "bà", "anh", "chị", "đồng chí"]);
  // Có các từ này giữa chức vụ và họ tên thì chức vụ đó là của người khác
  var NOT_TITLE = set(["giao", "phân", "ủy", "uỷ", "chỉ", "yêu", "đề", "gửi", "báo", "mời", "với", "và", "cùng", "do", "cho", "là", "của", "đã", "được", "ký", "các", "những"]);
  var AFTER_HEAD_PLURAL = set(["các", "những", "đơn", "và"]);
  var LINK_WORDS = set(["là", "hiện", "giữ", "chức", "vụ", "chức vụ"]);
  var SURNAMES = set(["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý",
    "Đinh", "Đào", "Trịnh", "Mai", "Lâm", "Hà", "Tạ", "Cao", "Tô", "Lương", "Lưu", "Trương", "Đoàn", "Phùng", "Vương", "Chu", "Châu", "Triệu",
    "Quách", "Thái", "Nông", "Hứa", "Kiều", "La", "Lại", "Tống", "Tăng", "Bạch", "Từ", "Thân", "Ninh", "Nghiêm", "Doãn", "Đàm", "Khuất", "Ma", "Lò", "Quàng", "Cầm", "Vi", "Giàng", "Sầm", "Âu", "Văn", "Ông", "Tôn", "Mạc", "Viên", "Đồng", "Phí", "Cù", "Mạch", "Lục", "Hầu"]);
  var PLACE_WORDS = set(["tỉnh", "phố", "tp", "quận", "huyện", "phường", "xã", "thôn", "ấp", "đường", "trấn"]);
  var ABBR = { "cqcsđt": "cơ quan cảnh sát điều tra", "cqđt": "cơ quan điều tra", "csđt": "cảnh sát điều tra", "cqanđt": "cơ quan an ninh điều tra", "anđt": "an ninh điều tra",
    "cshs": "cảnh sát hình sự", "ca": "công an", "tp": "thành phố", "vksnd": "viện kiểm sát nhân dân", "vks": "viện kiểm sát", "tand": "tòa án nhân dân", "ubnd": "ủy ban nhân dân", "cq": "cơ quan" };
  var ABBR_KEYS = {};
  Object.keys(ABBR).forEach(function (k) { ABBR_KEYS[keyOf(k)] = words(ABBR[k]).map(keyOf); });

  // ------------------------------------------------------------------
  // Tách chữ
  // ------------------------------------------------------------------
  function tokenize(line, offset) {
    var out = [], m, last = 0;
    WORD_RE.lastIndex = 0;
    while ((m = WORD_RE.exec(line)) !== null) {
      out.push({ w: m[0], k: keyOf(m[0]), s: offset + m.index, e: offset + m.index + m[0].length, gap: line.slice(last, m.index) });
      last = m.index + m[0].length;
    }
    return out;
  }
  function onlySpace(g) { return /^\s*$/.test(g); }
  function matchAt(toks, i, ks) {
    if (i < 0 || i + ks.length > toks.length) return false;
    for (var n = 0; n < ks.length; n++) if (toks[i + n].k !== ks[n] || (n && !onlySpace(toks[i + n].gap))) return false;
    return true;
  }
  // Chức vụ bắt đầu tại i -> số chữ (0 nếu không phải)
  function headAt(toks, i) {
    var from = i < toks.length && toks[i].k === DEPUTY ? 1 : 0;
    for (var h = 0; h < HEADS.length; h++) if (matchAt(toks, i + from, HEADS[h]) && (!from || onlySpace(toks[i + 1].gap))) return HEADS[h].length + from;
    return 0;
  }
  function rankAt(toks, i) {
    return i >= 0 && i + 1 < toks.length && onlySpace(toks[i + 1].gap) && RANKS.hasOwnProperty(toks[i].k + " " + toks[i + 1].k);
  }
  function has(o, k) { return o.hasOwnProperty(k); }
  function joinKeys(toks) { return toks.map(function (t) { return t.k; }).join(" "); }
  function rawText(toks) { return toks.map(function (t) { return t.w; }).join(" "); }
  // Mở chữ viết tắt, mỗi chữ vẫn nhớ vị trí gốc
  function expand(toks) {
    var out = [];
    toks.forEach(function (t) {
      (has(ABBR_KEYS, t.k) ? ABBR_KEYS[t.k] : [t.k]).forEach(function (k) { out.push({ k: k, s: t.s, e: t.e }); });
    });
    return out;
  }
  function isCap(w) { return w.charAt(0) !== w.charAt(0).toLowerCase(); }

  // ------------------------------------------------------------------
  // Đọc hiểu một điều đã dạy
  // ------------------------------------------------------------------
  function parseTitles(text, toks) {
    var titles = [];
    for (var i = 0; i < toks.length; i++) {
      var n = headAt(toks, i);
      if (!n) continue;
      var end = i + n;
      while (end < toks.length && !/[,;.()\n]/.test(toks[end].gap) && !headAt(toks, end) && toks[end].k !== keyOf("kiêm")) end++;
      var org = toks.slice(i + n, end);
      while (org.length && has(HONORIFICS, org[org.length - 1].k)) org.pop();
      if (org.length > 1 && has(HONORIFICS, joinKeys(org.slice(-2)))) org = org.slice(0, -2);
      titles.push({ head: rawText(toks.slice(i, i + n)), headKey: joinKeys(toks.slice(i, i + n)), org: rawText(org), orgKeys: expand(org).map(function (t) { return t.k; }) });
      i = end - 1;
    }
    return titles;
  }

  function parse(text) {
    text = nfc(text).replace(/\s+/g, " ").replace(/^ | $/g, "");
    var toks = tokenize(text, 0), i, n, nameFrom = -1, nameTo = -1, rank = "";
    for (i = 0; i < toks.length; i++) if (rankAt(toks, i)) { rank = RANKS[toks[i].k + " " + toks[i + 1].k]; nameFrom = i + 2; break; }
    function stop(j) {
      return j >= toks.length || headAt(toks, j) || rankAt(toks, j) || has(LINK_WORDS, toks[j].k) || /\d/.test(toks[j].w) || (j > nameFrom && !onlySpace(toks[j].gap));
    }
    if (rank) {
      var caps = nameFrom < toks.length && isCap(toks[nameFrom].w);
      for (n = nameFrom; !stop(n) && n - nameFrom < 5 && (!caps || isCap(toks[n].w)); n++) { /* đi hết họ tên */ }
      if (n - nameFrom >= 2) nameTo = n;
    } else {
      // Không ghi cấp bậc: tìm 3–5 chữ viết hoa liền nhau, bắt đầu bằng họ người Việt, không phải địa danh
      for (i = 0; i < toks.length && nameTo < 0; i++) {
        if (!isCap(toks[i].w) || !has(SURNAMES, toks[i].k)) continue;
        if (i && onlySpace(toks[i].gap) && (has(PLACE_WORDS, toks[i - 1].k) || (isCap(toks[i - 1].w) && has(SURNAMES, toks[i - 1].k)))) continue;
        nameFrom = i;
        for (n = i; !stop(n) && n - i < 5 && isCap(toks[n].w); n++) { /* đi hết họ tên */ }
        if (n - i >= 3) nameTo = n;
      }
    }
    if (nameTo < 0) return { text: text, person: null, words: toks.map(function (t) { return t.w; }), keys: toks.map(function (t) { return t.k; }) };
    var nameToks = toks.slice(nameFrom, nameTo);
    var name = nameToks.map(function (t) { return t.w.charAt(0).toUpperCase() + t.w.slice(1); }).join(" ");
    var before = parseTitles(text, toks.slice(0, rank ? nameFrom - 2 : nameFrom));
    var after = parseTitles(text, toks.slice(nameTo));
    return { text: text, person: { name: name, keys: nameToks.map(function (t) { return t.k; }), rank: rank, rankKey: rank ? keys(rank) : "", titles: before.concat(after) } };
  }

  // Dòng mô tả để người dùng biết máy đã hiểu điều vừa dạy thế nào
  function describe(p) {
    if (!p.person) return p.keys.length > 1 ? "Cụm từ: máy nhắc khi viết sai dấu" : "Chỉ dùng cho các nút AI";
    var parts = ["Họ tên: " + p.person.name];
    if (p.person.rank) parts.push("Cấp bậc: " + p.person.rank);
    if (p.person.titles.length) parts.push("Chức vụ: " + p.person.titles.map(function (t) { return t.head + (t.org ? " " + t.org : ""); }).join("; "));
    return parts.join(" · ");
  }

  // ------------------------------------------------------------------
  // So sánh
  // ------------------------------------------------------------------
  function distance(a, b) {
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev.push(j);
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      prev = cur;
    }
    return prev[b.length];
  }
  function isPrefix(a, b) {
    for (var i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return false;
    return true;
  }
  function limit(n) { return n < 3 ? 0 : Math.max(1, Math.floor(n / 3)); }

  // So chức vụ trong văn bản với các chức vụ đã dạy -> null (đúng hoặc không chắc) hoặc { s, e, neu, why }
  function compareTitle(head, orgToks, titles, exactEnd) {
    var hk = joinKeys(head), org = expand(orgToks), ks = org.map(function (t) { return t.k; });
    var same = titles.filter(function (t) { return t.headKey === hk; });
    if (!same.length) {
      var fit = titles.filter(function (t) { return isPrefix(ks, t.orgKeys); })[0], t0 = fit || titles[0];
      var res = { s: head[0].s, e: head[head.length - 1].e, neu: t0.head, why: "chức vụ là \"" + t0.head + "\", không phải \"" + rawText(head) + "\"" };
      if (!fit) {
        // Đơn vị cũng khác: phải thay cả cụm. Không rõ cụm kết thúc ở đâu thì chỉ nhắc.
        res.neu = t0.head + (t0.org ? " " + t0.org : "");
        res.why = "chức vụ là \"" + res.neu + "\", không phải \"" + rawText(head) + "\"";
        if (exactEnd) res.e = orgToks[orgToks.length - 1].e; else res.noFix = true;
      }
      return res;
    }
    if (same.some(function (t) { return isPrefix(ks, t.orgKeys); })) return { ok: true };
    var hit = null;
    same.forEach(function (t) {
      var T = t.orgKeys, from = exactEnd ? ks.length : Math.max(1, T.length - 1), to = exactEnd ? ks.length : Math.min(ks.length, T.length + 1), best = null;
      for (var n = from; n <= to; n++) {
        var d = distance(ks.slice(0, n), T);
        if (d <= limit(T.length) && (!best || d < best.d)) best = { d: d, n: n };
      }
      if (best && !hit) hit = { s: org[0].s, e: org[best.n - 1].e, neu: t.org, why: "chức vụ là \"" + t.head + " " + t.org + "\"" };
    });
    return hit;
  }

  function titleBefore(toks, at, titles) {
    var i = at, comma = false;
    if (i > 1 && has(HONORIFICS, toks[i - 2].k + " " + toks[i - 1].k)) i -= 2;
    else if (i > 0 && has(HONORIFICS, toks[i - 1].k)) i--;
    for (var j = i; j <= at && j < toks.length; j++) if (/[;.()]/.test(toks[j].gap)) return null; else if (/,/.test(toks[j].gap)) comma = true;
    for (var h = i - 1; h >= 0 && i - h <= 20; h--) {
      if (has(NOT_TITLE, toks[h].k)) return null;
      var n = headAt(toks, h);
      if (n && h + n <= i) {
        if (h > 0 && onlySpace(toks[h].gap)) {
          if (toks[h - 1].k === DEPUTY) { h--; n++; }
          if (h > 0 && has(FORMER, toks[h - 1].k)) return { ok: true };
        }
        var r = compareTitle(toks.slice(h, h + n), toks.slice(h + n, i), titles, true);
        // "Giám đốc ..., Đại tá X" có thể là hai người khác nhau: chỉ dùng để xác nhận đúng
        return comma && r && !r.ok ? null : r;
      }
      if (!/^[\s]*$/.test(toks[h].gap)) return null;
    }
    return null;
  }

  function titleAfter(toks, at, titles) {
    var i = at;
    while (i < toks.length && has(LINK_WORDS, toks[i].k) && i - at < 4) i++;
    if (i >= toks.length || /[.;]/.test(toks[at].gap)) return null;
    if (has(FORMER, toks[i].k)) return { ok: true };
    var n = headAt(toks, i);
    if (!n) return null;
    var end = i + n;
    if (end < toks.length && has(AFTER_HEAD_PLURAL, toks[end].k)) return null;
    while (end < toks.length && !/[,;.:()\-\u2013\u2014]/.test(toks[end].gap) && end - i < 25) end++;
    return compareTitle(toks.slice(i, i + n), toks.slice(i + n, end), titles, false);
  }

  // Khối chữ ký: họ tên đứng riêng một dòng, chức vụ ở dòng phía trên
  function signatureTitle(lines, li, titles) {
    for (var k = li - 1, seen = 0; k >= 0 && seen < 8; k--, seen++) {
      var L = lines[k];
      if (!L.toks.length || /^\s*\(.*\)\s*$/.test(L.text)) continue;
      var n = headAt(L.toks, 0);
      if (!n || L.toks.length > 20 || /[.;:]\s*$/.test(L.text)) return null;
      if (L.toks.length > n && has(AFTER_HEAD_PLURAL, L.toks[n].k)) return null;
      return compareTitle(L.toks.slice(0, n), L.toks.slice(n), titles, true);
    }
    return null;
  }

  function likeCase(orig, neu) {
    return orig === orig.toUpperCase() && orig !== orig.toLowerCase() ? neu.toUpperCase() : neu;
  }

  // ------------------------------------------------------------------
  // Kiểm tra văn bản
  //   notes: danh sách câu đã dạy; opts.full: cả văn bản (khi text chỉ là đoạn đang chọn)
  // ------------------------------------------------------------------
  function check(text, notes, opts) {
    text = nfc(text);
    var full = nfc((opts && opts.full) || text);
    var parsed = notes.map(parse), lines = [], pos = 0, found = [], taught = {};
    parsed.forEach(function (p) { if (p.person) taught[p.person.keys.join(" ")] = true; });
    text.split(/([\r\n\u000b\t\u0007])/).forEach(function (part, i) {
      if (i % 2 === 0) lines.push({ text: part, s: pos, toks: tokenize(part, pos) });
      pos += part.length;
    });

    function report(line, s, e, edits, why, note) {
      var fixed = null;
      if (edits.length && !edits.some(function (x) { return x.noFix; })) {
        edits.sort(function (a, b) { return a.s - b.s; });
        fixed = "";
        var at = s;
        edits.forEach(function (x) { fixed += text.slice(at, x.s) + likeCase(text.slice(x.s, x.e), x.neu); at = x.e; });
        fixed += text.slice(at, e);
      }
      found.push({ line: line, s: s, e: e, fixed: fixed, why: why, note: note });
    }

    function checkPerson(p, note) {
      var len = p.keys.length, bareName = p.keys.map(bare);
      lines.forEach(function (L, li) {
        for (var i = 0; i + len <= L.toks.length; i++) {
          var win = L.toks.slice(i, i + len), ok = true, n;
          for (n = 1; n < len; n++) if (!onlySpace(win[n].gap)) ok = false;
          if (!ok) continue;
          var exact = matchAt(L.toks, i, p.keys), ranked = rankAt(L.toks, i - 2) && onlySpace(L.toks[i].gap);
          var rankKey = ranked ? L.toks[i - 2].k + " " + L.toks[i - 1].k : "";
          if (!exact) {
            // Chỉ nghi viết sai họ tên khi khác dấu, hoặc khác một chữ cái mà cấp bậc trùng khớp
            if (has(taught, joinKeys(win)) || !win.every(function (t) { return isCap(t.w); })) continue;
            var diff = 0;
            for (n = 0; n < len; n++) diff += distance(bare(win[n].k), bareName[n]);
            if (diff > 1 || (diff === 1 && !(p.rankKey && rankKey === p.rankKey))) continue;
          }
          var edits = [], why = [], s = win[0].s, e = win[len - 1].e;
          if (!exact) { edits.push({ s: s, e: e, neu: p.name }); why.push("họ tên là \"" + p.name + "\""); }
          if (ranked && p.rankKey && keys(RANKS[rankKey]).replace("sy", "si") !== p.rankKey.replace("sy", "si")) {
            s = L.toks[i - 2].s;
            edits.push({ s: s, e: L.toks[i - 1].e, neu: p.rank });
            why.push("cấp bậc là \"" + p.rank + "\", không phải \"" + rawText(L.toks.slice(i - 2, i)) + "\"");
          }
          if (p.titles.length) {
            var start = ranked ? i - 2 : i;
            var a = titleBefore(L.toks, start, p.titles), b = titleAfter(L.toks, i + len, p.titles), t = null;
            if (!(a && a.ok) && !(b && b.ok)) t = a || b;
            if (t) {
              edits.push(t); why.push(t.why);
              s = Math.min(s, t.s); e = Math.max(e, t.e);
            } else if (start === 0 && i + len === L.toks.length) {
              // Chức vụ nằm ở dòng khác nên không sửa tự động được, chỉ nhắc
              var sig = signatureTitle(lines, li, p.titles);
              if (sig && !sig.ok) {
                if (edits.length) report(L, s, e, edits, why, note);
                report(L, win[0].s, e, [], ["phần chữ ký phía trên: " + sig.why], note);
                continue;
              }
            }
          }
          if (edits.length) report(L, s, e, edits, why, note);
        }
      });
    }

    function checkPhrase(p, note) {
      var len = p.keys.length;
      if (len < 2) return;
      var want = p.keys.map(bare).join(" ");
      lines.forEach(function (L) {
        for (var i = 0; i + len <= L.toks.length; i++) {
          var win = L.toks.slice(i, i + len);
          if (win.map(function (t) { return bare(t.k); }).join(" ") !== want || joinKeys(win) === p.keys.join(" ")) continue;
          if (win.some(function (t, n) { return n && !onlySpace(t.gap); })) continue;
          var edits = [];
          win.forEach(function (t, n) { if (t.k !== p.keys[n]) edits.push({ s: t.s, e: t.e, neu: p.words[n] }); });
          report(L, win[0].s, win[len - 1].e, edits, ["viết đúng là \"" + p.words.join(" ") + "\""], note);
        }
      });
    }

    parsed.forEach(function (p) { if (p.person) checkPerson(p.person, p.text); else checkPhrase(p, p.text); });

    // Gộp các chỗ giống hệt nhau
    var groups = {}, out = [];
    found.forEach(function (f) {
      f.search = text.slice(f.s, f.e);
      var k = f.search + "\u0001" + f.fixed + "\u0001" + f.why.join();
      if (groups[k]) { groups[k].count++; return; }
      f.count = 1;
      groups[k] = f;
      out.push(f);
    });

    // Lệnh sửa của add-in thay MỌI chỗ khớp với "search". Nếu chuỗi đó còn nằm ở chỗ khác đang viết đúng
    // ("Thủ trưởng..." nằm trong "Phó Thủ trưởng...") thì lấy thêm chữ phía trước; vẫn trùng thì không gợi ý sửa.
    function times(s) { return full.split(s).length - 1; }
    out.forEach(function (f) {
      f.display = f.search;
      if (f.fixed === null || times(f.search) <= f.count) return;
      var s = f.s, line = f.line;
      while (s > line.s) {
        var cut = text.slice(line.s, s).replace(/\s+$/, "").search(/\S+$/);
        if (cut < 0) break;
        s = line.s + cut;
        var wide = text.slice(s, f.e);
        if (times(wide) <= 1) { f.fixed = text.slice(s, f.s) + f.fixed; f.search = wide; f.count = 1; return; }
      }
      f.fixed = null;
    });

    return out.sort(function (a, b) { return a.s - b.s; }).map(function (f) {
      return { display: f.display, search: f.search, pos: f.s, count: f.count, status: "canh_bao", note: f.note,
        reason: "Theo điều bạn đã dạy, " + f.why.join("; ") + ".", suggestions: f.fixed !== null && f.search.length <= 250 ? [f.fixed] : [] };
    });
  }

  // Thêm một điều vào danh sách. Dạy lại về cùng một người (hoặc cùng một câu) thì thay điều cũ.
  function add(notes, text) {
    var p = parse(text), k = p.person ? p.person.keys.join(" ") : null, replaced = [];
    var kept = notes.filter(function (n) {
      var q = parse(n), same = k ? !!q.person && q.person.keys.join(" ") === k : !q.person && q.keys.join(" ") === p.keys.join(" ");
      if (same) replaced.push(n);
      return !same;
    });
    return { notes: kept.concat([p.text]), replaced: replaced, parsed: p };
  }

  var api = { parse: parse, describe: describe, check: check, add: add };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MemoryChecker = api;
})(this);
