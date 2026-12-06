/*
 * vn-checker.js — Bộ kiểm tra chính tả tiếng Việt (chạy offline, miễn phí)
 *
 * Cách hoạt động:
 *   1. Tách văn bản thành từng tiếng (âm tiết).
 *   2. Kiểm tra mỗi tiếng có ghép đúng luật tiếng Việt không:
 *      phụ âm đầu + vần hợp lệ, luật c/k, g/gh, ng/ngh, dấu thanh với vần p/t/c/ch,
 *      không có hai dấu thanh trong một tiếng.
 *   3. Phát hiện lỗi gõ Telex chưa chuyển dấu (VD: "vieejt" -> "việt").
 *   4. Dò các cụm từ hay viết sai (VD: "chia sẽ" -> "chia sẻ").
 *
 * Viết bằng JavaScript đời cũ (ES5) để chạy được cả trên Word 2016/2019.
 */
(function (root) {
  "use strict";

  // ---------------------------------------------------------------
  // 1. Bảng dấu thanh: 0 ngang, 1 huyền, 2 sắc, 3 hỏi, 4 ngã, 5 nặng
  // ---------------------------------------------------------------
  var TONE_TABLE = {
    "a": "aàáảãạ", "ă": "ăằắẳẵặ", "â": "âầấẩẫậ",
    "e": "eèéẻẽẹ", "ê": "êềếểễệ", "i": "iìíỉĩị",
    "o": "oòóỏõọ", "ô": "ôồốổỗộ", "ơ": "ơờớởỡợ",
    "u": "uùúủũụ", "ư": "ưừứửữự", "y": "yỳýỷỹỵ"
  };
  var TONE_NAMES = ["không dấu", "huyền", "sắc", "hỏi", "ngã", "nặng"];

  var CHAR_INFO = {};
  Object.keys(TONE_TABLE).forEach(function (base) {
    var s = TONE_TABLE[base];
    for (var t = 0; t < 6; t++) CHAR_INFO[s.charAt(t)] = { base: base, tone: t };
  });

  var VOWELS = "aăâeêioôơuưy";
  var MARKED_VOWELS = "ăâêôơư"; // nguyên âm có mũ/móc
  var VN_SPECIAL = /[ăâêôơưđàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/;

  // Các chữ cái dùng để tách từ (Latin + tiếng Việt + dấu tổ hợp)
  var LETTER_CLASS = "A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u017F\\u01A0\\u01A1\\u01AF\\u01B0\\u0300-\\u036F\\u1EA0-\\u1EF9";
  var WORD_RE_SRC = "[" + LETTER_CLASS + "]+";

  function nfc(s) {
    s = String(s == null ? "" : s);
    return s.normalize ? s.normalize("NFC") : s;
  }
  function isVowel(c) { return VOWELS.indexOf(c) >= 0; }

  // Tách dấu thanh: "việt" -> { base: "viêt", tone: 5 }
  function stripTone(word) {
    var base = "", tone = 0, tones = [];
    for (var i = 0; i < word.length; i++) {
      var c = word.charAt(i), info = CHAR_INFO[c];
      if (info) {
        base += info.base;
        if (info.tone) { tone = info.tone; tones.push(info.tone); }
      } else {
        base += c;
      }
    }
    return { base: base, tone: tone, tones: tones };
  }

  // ---------------------------------------------------------------
  // 2. Phụ âm đầu và vần hợp lệ
  // ---------------------------------------------------------------
  var ONSETS = ["ngh", "ng", "gh", "gi", "kh", "nh", "ph", "th", "tr", "ch",
    "b", "c", "d", "đ", "g", "h", "k", "l", "m", "n", "p", "r", "s", "t", "v", "x", ""];

  var RHYME_LIST = (
    "a ai ao au ay ac ach am an ang anh ap at " +
    "ăc ăm ăn ăng ăp ăt " +
    "âu ây âc âm ân âng âp ât " +
    "e eo ec em en eng ep et " +
    "ê êu êch êm ên ênh êp êt " +
    "i ia iu ich im in inh ip it " +
    "iêc iêm iên iêng iêp iêt iêu " +
    "yêm yên yêt yêu " +
    "o oi oc om on ong op ot ooc oong " +
    "ô ôi ôc ôm ôn ông ôp ôt " +
    "ơ ơi ơm ơn ơp ơt " +
    "u ua ui uc um un ung up ut " +
    "uôc uôi uôm uôn uông uôt " +
    "ư ưa ưi ưu ưc ưm ưng ưt " +
    "ươc ươi ươm ươn ương ươp ươt ươu " +
    "oa oac oach oai oam oan oang oanh oao oap oat oay " +
    "oăc oăm oăn oăng oăt " +
    "oe oen oeo oet " +
    "uân uâng uât uây " +
    "uê uêch uênh " +
    "uy uya uych uyên uyêt uyn uynh uyp uyt uyu " +
    "uơ y"
  ).split(" ");
  var RHYMES = {};
  RHYME_LIST.forEach(function (r) { if (r) RHYMES[r] = true; });

  // Tìm mọi cách tách (phụ âm đầu, vần) hợp lệ
  function splitSyllable(base) {
    var parses = [];
    if (base.indexOf("qu") === 0) {
      var rq = base.slice(1); // giữ "u" làm âm đệm: "quốc" -> q + "uôc"
      // Sau "q", âm đệm viết là "u" thay cho "o": quan = q + oan, quen = q + oen, quăng = q + oăng
      if (rq.length > 1 && (RHYMES[rq] || RHYMES["o" + rq.slice(1)])) parses.push({ onset: "qu", rhyme: rq });
      return parses;
    }
    if (base.charAt(0) === "q") return parses; // q luôn phải đi với u
    for (var i = 0; i < ONSETS.length; i++) {
      var on = ONSETS[i];
      if (base.indexOf(on) !== 0) continue;
      var rest = base.slice(on.length);
      if (!rest) continue;
      if (on === "gi") {
        if (RHYMES[rest]) parses.push({ onset: "gi", rhyme: rest });
        else if (RHYMES["i" + rest]) parses.push({ onset: "gi", rhyme: "i" + rest }); // "giết" = gi + iêt
        continue;
      }
      if (RHYMES[rest]) parses.push({ onset: on, rhyme: rest });
    }
    return parses;
  }

  // Luật chính tả cho một cách tách
  function ruleError(p, tone) {
    var r0 = p.rhyme.charAt(0);
    var front = "ieê".indexOf(r0) >= 0;
    if (p.onset === "c" && (front || r0 === "y")) return { code: "c_k", onset: "k" };
    if (p.onset === "k" && !(front || r0 === "y")) return { code: "k_c", onset: "c" };
    if (p.onset === "g" && (r0 === "e" || r0 === "ê")) return { code: "g_gh", onset: "gh" };
    if (p.onset === "gh" && !front) return { code: "gh_g", onset: "g" };
    if (p.onset === "ng" && front) return { code: "ng_ngh", onset: "ngh" };
    if (p.onset === "ngh" && !front) return { code: "ngh_ng", onset: "ng" };
    if (/(c|ch|p|t)$/.test(p.rhyme) && tone !== 2 && tone !== 5) return { code: "stop_tone" };
    return null;
  }

  // Kiểm tra một tiếng (đã viết thường)
  function validate(lower) {
    var st = stripTone(lower);
    if (st.tones.length > 1) return { valid: false, code: "two_tones", st: st };
    var parses = splitSyllable(st.base);
    if (!parses.length) return { valid: false, code: "structure", st: st };
    var first = null;
    for (var i = 0; i < parses.length; i++) {
      var e = ruleError(parses[i], st.tone);
      if (!e) return { valid: true, st: st };
      if (!first) { first = e; first.parse = parses[i]; }
    }
    return { valid: false, code: first.code, fixOnset: first.onset, parse: first.parse, st: st };
  }
  function isValidSyllable(lower) { return validate(lower).valid; }

  // ---------------------------------------------------------------
  // 3. Đặt dấu thanh vào đúng chỗ (kiểu cũ: hòa, thủy, của)
  // ---------------------------------------------------------------
  function placeTone(base, tone) {
    if (!tone) return base;
    var chars = base.split("");
    var start = -1, end = -1, i;
    for (i = 0; i < chars.length; i++) {
      if (isVowel(chars[i])) { if (start < 0) start = i; end = i; }
      else if (start >= 0) break;
    }
    if (start < 0) return base;
    if (start > 0 && end > start &&
        ((chars[start - 1] === "q" && chars[start] === "u") ||
         (chars[start - 1] === "g" && chars[start] === "i"))) start++;
    var pos = -1;
    for (i = start; i <= end; i++) if (MARKED_VOWELS.indexOf(chars[i]) >= 0) pos = i;
    if (pos < 0) {
      var len = end - start + 1, hasFinal = end < chars.length - 1;
      if (len === 1) pos = start;
      else if (hasFinal) pos = end;
      else if (len === 3) pos = start + 1;
      else pos = start;
    }
    chars[pos] = TONE_TABLE[chars[pos]].charAt(tone);
    return chars.join("");
  }

  // ---------------------------------------------------------------
  // 4. Đoán lỗi gõ Telex chưa chuyển dấu: "vieejt" -> "việt"
  // ---------------------------------------------------------------
  var TELEX_TONES = { s: 2, f: 1, r: 3, x: 4, j: 5 };
  function telexDecode(lower) {
    var st = stripTone(lower), s = st.base, tone = st.tone, key = "";
    var out = "", seenVowel = false;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (seenVowel && TELEX_TONES.hasOwnProperty(c)) { tone = TELEX_TONES[c]; key = c; continue; }
      if (isVowel(c)) seenVowel = true;
      out += c;
    }
    var m = out.replace(/^dd/, "đ")
      .replace(/uwow/g, "ươ").replace(/uow/g, "ươ")
      .replace(/ow/g, "ơ").replace(/uw/g, "ư").replace(/aw/g, "ă")
      .replace(/aa/g, "â").replace(/ee/g, "ê").replace(/oo/g, "ô")
      .replace(/w/g, "ư");
    var modified = m !== out;
    if (/[fjwz]/.test(m)) return null;
    if (!modified && !key) return null;
    var result = placeTone(m, tone);
    if (result === lower || !isValidSyllable(result)) return null;
    return { result: result, key: key, modified: modified };
  }

  // ---------------------------------------------------------------
  // 5. Sinh gợi ý sửa
  // ---------------------------------------------------------------
  var FAMILY = { a: "aăâ", "ă": "aăâ", "â": "aăâ", e: "eê", "ê": "eê",
    o: "oôơ", "ô": "oôơ", "ơ": "oôơ", u: "uư", "ư": "uư", d: "dđ", "đ": "dđ", i: "iy", y: "iy" };

  function editCandidates(lower, st) {
    var base = st.base, tone = st.tone, out = [];
    function add(b, t) {
      var w = placeTone(b, t);
      if (w !== lower && out.indexOf(w) < 0 && isValidSyllable(w)) out.push(w);
    }
    var i, j;
    for (i = 0; i < base.length; i++) {           // đổi chữ cùng họ: a/ă/â, o/ô/ơ...
      var fam = FAMILY[base.charAt(i)];
      if (!fam) continue;
      for (j = 0; j < fam.length; j++) {
        if (fam.charAt(j) !== base.charAt(i)) add(base.slice(0, i) + fam.charAt(j) + base.slice(i + 1), tone);
      }
    }
    for (i = 0; i < base.length; i++) add(base.slice(0, i) + base.slice(i + 1), tone);  // thừa 1 chữ
    for (i = 1; i <= base.length; i++) {                                                 // thiếu 1 chữ
      for (j = 0; j < 8; j++) add(base.slice(0, i) + "nghicmtu".charAt(j) + base.slice(i), tone);
    }
    for (i = 0; i < base.length - 1; i++) {                                              // gõ ngược 2 chữ
      add(base.slice(0, i) + base.charAt(i + 1) + base.charAt(i) + base.slice(i + 2), tone);
    }
    return out;
  }

  function applyCase(orig, s) {
    if (!orig) return s;
    var up = orig.toUpperCase(), low = orig.toLowerCase();
    if (orig.length > 1 && orig === up && up !== low) return s.toUpperCase();
    var f = orig.charAt(0);
    if (f !== f.toLowerCase()) return s.charAt(0).toUpperCase() + s.slice(1);
    return s;
  }

  // Từ nước ngoài hay gặp — không báo lỗi
  var WHITELIST = {};
  ("ok oke okay email online offline internet website web video facebook zalo youtube tiktok google " +
   "app file pdf word excel wifi laptop game show idol fan marketing livestream link code admin fanpage " +
   "inbox comment like share post page covid virus vaccine test check team group chat shop sale ship " +
   "shipper teen how now low bow see too soon room seen door boom moon noon bee dawn bus max mix box tax " +
   "car bar per cv ceo kpi").split(" ").forEach(function (w) { if (w) WHITELIST[w] = true; });

  var RULE_TEXT = {
    c_k: "Trước i, e, ê, y phải viết \"k\" chứ không viết \"c\"",
    k_c: "\"k\" chỉ đứng trước i, e, ê, y — ở đây phải viết \"c\"",
    g_gh: "Trước e, ê phải viết \"gh\"",
    gh_g: "\"gh\" chỉ đứng trước i, e, ê — ở đây phải viết \"g\"",
    ng_ngh: "Trước i, e, ê phải viết \"ngh\"",
    ngh_ng: "\"ngh\" chỉ đứng trước i, e, ê — ở đây phải viết \"ng\"",
    stop_tone: "Tiếng kết thúc bằng c, ch, p, t chỉ đi với dấu sắc hoặc nặng",
    two_tones: "Một tiếng không thể có hai dấu thanh",
    structure: "Không ghép thành tiếng Việt hợp lệ — có thể gõ sai"
  };

  // Kiểm tra một từ. Trả về null nếu đúng (hoặc bỏ qua), ngược lại trả về lỗi.
  function checkWord(word, opts) {
    opts = opts || {};
    var w = nfc(word);
    var lower = w.toLowerCase();
    if (!lower) return null;
    if (WHITELIST[lower] || (opts.userDict && opts.userDict[lower])) return null;

    var v = validate(lower);
    if (v.valid) return null;
    if (!/[aăâeêioôơuưy]/.test(v.st.base)) return null; // ký hiệu, chữ cái đơn lẻ

    var hasVn = VN_SPECIAL.test(lower);
    var tel = telexDecode(lower);
    var strongTelex = !!tel && (hasVn || tel.modified || tel.key === "f" || tel.key === "j");

    if (!hasVn && !strongTelex) {
      if (w.length >= 2 && w === w.toUpperCase()) return null;   // chữ viết tắt: UBND, HCM
      if (/^[A-Z]/.test(w)) return null;                         // tên riêng nước ngoài
      if (/[fjwz]/.test(lower)) return null;                     // chữ cái không có trong tiếng Việt
      if (opts.skipForeign !== false) return null;               // từ không dấu, có thể là tiếng Anh
    }

    var res = { word: w, code: v.code, reason: "", suggestions: [], confident: false };
    if (strongTelex) {
      res.code = "telex";
      res.reason = "Có vẻ gõ Telex nhưng chưa chuyển thành chữ có dấu";
      res.suggestions.push(tel.result);
      res.confident = true;
    } else {
      res.reason = RULE_TEXT[v.code] || RULE_TEXT.structure;
      var st = v.st, i;
      if (v.code === "two_tones") {
        for (i = 0; i < st.tones.length; i++) res.suggestions.push(placeTone(st.base, st.tones[i]));
      } else if (v.code === "stop_tone") {
        res.suggestions.push(placeTone(st.base, 2), placeTone(st.base, 5));
        res.reason += st.tone ? " (đang là dấu " + TONE_NAMES[st.tone] + ")" : " (đang không có dấu)";
      } else if (v.fixOnset) {
        var b = v.fixOnset + st.base.slice(v.parse.onset.length);
        if (v.parse.onset === "gi") b = v.fixOnset + st.base.slice(2);
        var fixed = placeTone(b, st.tone);
        if (isValidSyllable(fixed)) { res.suggestions.push(fixed); res.confident = true; }
      }
      var edits = editCandidates(lower, st);
      for (i = 0; i < edits.length; i++) if (res.suggestions.indexOf(edits[i]) < 0) res.suggestions.push(edits[i]);
    }
    var clean = [];
    for (var k = 0; k < res.suggestions.length && clean.length < 5; k++) {
      var s = res.suggestions[k];
      if (s && s !== lower && clean.indexOf(s) < 0 && isValidSyllable(s)) clean.push(s);
    }
    res.suggestions = clean.map(function (s) { return applyCase(w, s); });
    if (!res.suggestions.length) res.confident = false;
    return res;
  }

  // ---------------------------------------------------------------
  // 6. Cụm từ hay viết sai: [sai, đúng, ghi chú]
  // ---------------------------------------------------------------
  var COMMON_ERRORS = [
    ["xuất xắc", "xuất sắc"], ["suất sắc", "xuất sắc"], ["chuẩn đoán", "chẩn đoán"],
    ["sáng lạng", "xán lạn"], ["xán lạng", "xán lạn"],
    ["tranh dành", "tranh giành"], ["dành giật", "giành giật"], ["giành dụm", "dành dụm"],
    ["dành chiến thắng", "giành chiến thắng"], ["giành riêng", "dành riêng"], ["giành thời gian", "dành thời gian"],
    ["cọ sát", "cọ xát"], ["sát nhập", "sáp nhập"], ["xát nhập", "sáp nhập"],
    ["chia sẽ", "chia sẻ"], ["san sẽ", "san sẻ"], ["rò rĩ", "rò rỉ"], ["bổ xung", "bổ sung"],
    ["sơ xuất", "sơ suất"], ["năng xuất", "năng suất"], ["lãng mạng", "lãng mạn"], ["dè bỉu", "dè bĩu"],
    ["chau chuốt", "trau chuốt"], ["trau giồi", "trau dồi"], ["chau dồi", "trau dồi"],
    ["đọc giả", "độc giả"], ["vô hình chung", "vô hình trung"], ["nổ lực", "nỗ lực"],
    ["bứt xúc", "bức xúc"], ["bức phá", "bứt phá"], ["dấu diếm", "giấu giếm"], ["giấu diếm", "giấu giếm"],
    ["sử lý", "xử lý"], ["sử lí", "xử lí"], ["xắp xếp", "sắp xếp"], ["sắp sếp", "sắp xếp"],
    ["chỉnh chu", "chỉn chu"], ["trân thành", "chân thành"], ["chân trọng", "trân trọng"],
    ["xem sét", "xem xét"], ["xắc xảo", "sắc sảo"], ["chính sác", "chính xác"],
    ["dải thưởng", "giải thưởng"], ["dõ ràng", "rõ ràng"], ["rỏ ràng", "rõ ràng"],
    ["sẳn sàng", "sẵn sàng"], ["rảnh rổi", "rảnh rỗi"], ["chẳng lẻ", "chẳng lẽ"], ["đẹp đẻ", "đẹp đẽ"],
    ["suy nghỉ", "suy nghĩ"], ["nghĩ ngơi", "nghỉ ngơi"], ["sữa chữa", "sửa chữa"], ["sửa chửa", "sửa chữa"],
    ["giữ dìn", "giữ gìn"], ["khuyếch trương", "khuếch trương"], ["khuyếch đại", "khuếch đại"],
    ["mải mải", "mãi mãi"], ["lổi lầm", "lỗi lầm"], ["hẵn hoi", "hẳn hoi"], ["dư giả", "dư dả"],
    ["giở dang", "dở dang"], ["kĩ lưởng", "kĩ lưỡng"], ["kỹ lưởng", "kỹ lưỡng"], ["giải bày", "giãi bày"],
    ["xuất sứ", "xuất xứ"], ["suất xứ", "xuất xứ"], ["sứ sở", "xứ sở"],
    ["chuyền đạt", "truyền đạt"], ["chuyền thống", "truyền thống"], ["chuyền hình", "truyền hình"],
    ["trinh phục", "chinh phục"], ["xinh viên", "sinh viên"], ["xinh nhật", "sinh nhật"],
    ["sinh đẹp", "xinh đẹp"], ["xử dụng", "sử dụng"], ["xác xuất", "xác suất"],
    ["chiến lượt", "chiến lược"], ["lượt bỏ", "lược bỏ"], ["tóm lượt", "tóm lược"],
    ["giữ liệu", "dữ liệu"], ["giữ dội", "dữ dội"], ["dàng buộc", "ràng buộc"], ["dành mạch", "rành mạch"],
    ["dức khoát", "dứt khoát"], ["bàng hoàn", "bàng hoàng"], ["ngoằn nghèo", "ngoằn ngoèo"],
    ["bánh trưng", "bánh chưng"], ["chưng bày", "trưng bày"], ["chả lời", "trả lời"],
    ["chách nhiệm", "trách nhiệm"], ["truẩn bị", "chuẩn bị"], ["dải quyết", "giải quyết"],
    ["thẫm quyền", "thẩm quyền"], ["thẫm phán", "thẩm phán"], ["dấy tờ", "giấy tờ"],
    ["thừa kết", "thừa kế"], ["di trúc", "di chúc"], ["sỡ hữu", "sở hữu"], ["tranh trấp", "tranh chấp"],
    ["trấp hành", "chấp hành"], ["sét xử", "xét xử"], ["xét sử", "xét xử"], ["nghỉa vụ", "nghĩa vụ"],
    ["khiếu lại", "khiếu nại"], ["bảng án", "bản án"], ["sử phạt", "xử phạt"], ["dám hộ", "giám hộ"],
    ["dao dịch", "giao dịch"], ["chình bày", "trình bày"],
    ["cũng cố", "củng cố"], ["củng như", "cũng như"], ["củng được", "cũng được"], ["củng không", "cũng không"],
    ["đả được", "đã được"], ["đả có", "đã có"], ["đả bị", "đã bị"], ["đả khai", "đã khai"], ["đả thực hiện", "đã thực hiện"],
    ["vẩn còn", "vẫn còn"], ["vẩn chưa", "vẫn chưa"], ["vẩn đang", "vẫn đang"], ["rỏ ràng", "rõ ràng"], ["làm rỏ", "làm rõ"],
    ["sẻ được", "sẽ được"], ["sẻ bị", "sẽ bị"], ["sẻ tiến hành", "sẽ tiến hành"], ["giải trình rỏ", "giải trình rõ"],
    ["dõ ràng", "rõ ràng"], ["lổi", "lỗi"], ["tạm dam", "tạm giam"], ["tạm dữ", "tạm giữ"], ["tạm giử", "tạm giữ"],
    ["chích xuất", "trích xuất"], ["trích suất", "trích xuất"], ["sác minh", "xác minh"], ["xác mình", "xác minh"],
    ["hồ sơ vụ ám", "hồ sơ vụ án"], ["khởi tố bị cang", "khởi tố bị can"], ["bị căn", "bị can"]
  ];

  // Tiếng hay gõ nhầm dấu hỏi/ngã: [sai, đúng, các từ đứng sau làm nó đúng, các từ đứng trước làm nó đúng]
  var TONE_SLIPS = {
    "đả": ["đã", "kích thông đảo phá động", "ẩu"],
    "vẩn": ["vẫn", "đục vơ vương", "lẩn"],
    "rỏ": ["rõ", "giọt dãi rả", "nhỏ"],
    "sẻ": ["sẽ", "chia ra", "chia san chim"],
    "củng": ["cũng", "cố", ""],
    "nhửng": ["những", "", ""],
    "hảy": ["hãy", "", ""],
    "mổi": ["mỗi", "", ""]
  };

  // ---------------------------------------------------------------
  // 7. Tách từ và kiểm tra cả đoạn văn
  // ---------------------------------------------------------------
  function tokenize(text) {
    var re = new RegExp(WORD_RE_SRC, "g"), m, tokens = [], last = 0;
    while ((m = re.exec(text)) !== null) {
      var t = { word: m[0], lower: m[0].toLowerCase(), index: m.index, sep: text.slice(last, m.index) };
      t.caps = t.word.length > 1 && t.word === t.word.toUpperCase() && t.word !== t.lower;   // CHỮ IN HOA
      t.start = !tokens.length || /[.!?…:;\r\n\u000b\u0007]\s*$/.test(t.sep) || /[\r\n\u000b]/.test(t.sep);  // đầu câu
      t.title = t.word.charAt(0) !== t.lower.charAt(0) && t.word.slice(1) === t.lower.slice(1);
      tokens.push(t);
      last = m.index + m[0].length;
    }
    return tokens;
  }
  // Từ viết hoa có được xét như chữ thường không: dòng IN HOA (tiêu đề) hoặc chữ đầu câu
  function caseFree(tokens, i) {
    var t = tokens[i];
    if (t.word === t.lower) return true;
    if (t.caps) {
      var p = tokens[i - 1], n = tokens[i + 1];
      return (p && p.caps && !/[\r\n]/.test(t.sep)) || (n && n.caps && !/[\r\n]/.test(n.sep));
    }
    return t.start && t.title;
  }

  // ---------------------------------------------------------------
  // 8. Từ điển và ngữ cảnh (dùng vn-dict.js nếu có)
  // ---------------------------------------------------------------
  // Từ ngữ nghiệp vụ pháp luật, công an (từ điển chung còn thiếu) — dùng để xét ngữ cảnh
  var DOMAIN_WORDS = (
    "tạm giam|tạm giữ|gia hạn|bị can|bị cáo|bị hại|người bị hại|người làm chứng|người bị tạm giữ|người bị tạm giam|" +
    "người bị bắt|người phạm tội|người tố giác|người bào chữa|người đại diện|người giám hộ|người phiên dịch|" +
    "người chứng kiến|người có quyền lợi|nghĩa vụ liên quan|điều tra viên|cán bộ điều tra|kiểm sát viên|thẩm phán|" +
    "hội thẩm|cơ quan điều tra|cơ quan cảnh sát điều tra|cảnh sát điều tra|cảnh sát hình sự|cảnh sát kinh tế|" +
    "cảnh sát giao thông|cảnh sát cơ động|cảnh sát khu vực|công an xã|công an phường|công an huyện|công an tỉnh|" +
    "công an thành phố|công an nhân dân|viện kiểm sát|viện kiểm sát nhân dân|tòa án nhân dân|trích xuất|trích lục|" +
    "trích sao|khởi tố|khởi tố vụ án|khởi tố bị can|không khởi tố|truy tố|truy nã|truy bắt|truy xét|truy vết|" +
    "đình chỉ|tạm đình chỉ|phục hồi|phê chuẩn|hủy bỏ|biện pháp ngăn chặn|cấm đi khỏi nơi cư trú|bảo lĩnh|đặt tiền|" +
    "tạm hoãn xuất cảnh|bắt khẩn cấp|bắt quả tang|quả tang|phạm tội quả tang|khám xét|khám nghiệm|" +
    "khám nghiệm hiện trường|hiện trường|tử thi|thực nghiệm điều tra|đối chất|nhận dạng|lời khai|ghi lời khai|" +
    "lấy lời khai|hỏi cung|bản tự khai|tường trình|bản tường trình|biên bản|kết luận điều tra|cáo trạng|bản án|" +
    "lệnh bắt|lệnh tạm giam|lệnh khám xét|lệnh thu giữ|thu giữ|niêm phong|mở niêm phong|kê biên|phong tỏa|" +
    "phong tỏa tài khoản|vật chứng|tang vật|tang chứng|chứng cứ|đồ vật|giám định|trưng cầu|trưng cầu giám định|" +
    "giám định viên|kết luận giám định|định giá|hội đồng định giá|định giá tài sản|tố giác|tin báo|" +
    "kiến nghị khởi tố|nguồn tin|nguồn tin về tội phạm|tố giác tội phạm|đơn trình báo|trình báo|đầu thú|tự thú|" +
    "ra đầu thú|đối tượng|nghi phạm|nghi can|đồng phạm|chủ mưu|cầm đầu|giúp sức|xúi giục|tòng phạm|tái phạm|" +
    "tái phạm nguy hiểm|tiền án|tiền sự|nhân thân|lý lịch|căn cước|căn cước công dân|định danh|" +
    "số định danh cá nhân|nơi cư trú|thường trú|tạm trú|hộ khẩu|tội danh|cấu thành|cấu thành tội phạm|" +
    "dấu hiệu tội phạm|tình tiết|tình tiết tăng nặng|tình tiết giảm nhẹ|trách nhiệm hình sự|truy cứu|" +
    "truy cứu trách nhiệm hình sự|miễn trách nhiệm hình sự|án treo|cải tạo không giam giữ|tù có thời hạn|" +
    "tù chung thân|tử hình|phạt tiền|tịch thu|xử phạt|xử phạt vi phạm hành chính|vi phạm hành chính|" +
    "quyết định xử phạt|giáo dục tại xã|cơ sở giáo dục bắt buộc|cai nghiện|cai nghiện bắt buộc|ma túy|chất ma túy|" +
    "ma túy tổng hợp|thuốc lắc|tàng trữ|vận chuyển|mua bán|tổ chức sử dụng|chứa chấp|sử dụng trái phép|trái phép|" +
    "chiếm đoạt|lừa đảo|lạm dụng tín nhiệm|trộm cắp|cướp giật|cưỡng đoạt|công nhiên|hủy hoại|cố ý gây thương tích|" +
    "thương tích|tỷ lệ tổn thương|tổn hại sức khỏe|giết người|hiếp dâm|dâm ô|đánh bạc|tổ chức đánh bạc|gá bạc|" +
    "cho vay lãi nặng|gây rối trật tự công cộng|chống người thi hành công vụ|người thi hành công vụ|" +
    "thi hành công vụ|buôn lậu|hàng cấm|hàng giả|tiền giả|vũ khí|vũ khí quân dụng|vũ khí thô sơ|công cụ hỗ trợ|" +
    "vật liệu nổ|pháo nổ|rửa tiền|tham ô|nhận hối lộ|đưa hối lộ|môi giới hối lộ|lợi dụng chức vụ|quyền hạn|" +
    "an ninh trật tự|trật tự an toàn xã hội|an toàn giao thông|tai nạn giao thông|nồng độ cồn|giấy phép lái xe|" +
    "đăng ký xe|biển kiểm soát|biển số|xe mô tô|xe máy|ô tô|điện thoại di động|tài khoản ngân hàng|sao kê|" +
    "chuyển khoản|mạng xã hội|không gian mạng|tội phạm công nghệ cao|dữ liệu điện tử|thiết bị điện tử|giám sát|" +
    "thụ lý|giải quyết|thời hạn giải quyết|thời hạn điều tra|thời hạn tạm giam|thời hạn tạm giữ|gia hạn tạm giam|" +
    "gia hạn điều tra|gia hạn tạm giữ|hết thời hạn|kết thúc điều tra|đề nghị truy tố|chuyển hồ sơ|hồ sơ vụ án|" +
    "hồ sơ vụ việc|vụ án|vụ việc|vụ án hình sự|tạm đình chỉ điều tra|phục hồi điều tra|điều tra bổ sung|trả hồ sơ|" +
    "yêu cầu điều tra|thẩm quyền|thẩm quyền điều tra|phân công|thủ trưởng|phó thủ trưởng|" +
    "thủ trưởng cơ quan điều tra|đội trưởng|phó đội trưởng|trưởng phòng|phó trưởng phòng|trưởng công an|" +
    "phó trưởng công an|đồng chí|cán bộ|chiến sĩ|tổ công tác|tuần tra|kiểm soát|tuần tra kiểm soát|chốt chặn|" +
    "mật phục|trinh sát|nghiệp vụ|biện pháp nghiệp vụ|hồ sơ nghiệp vụ|địa bàn|phối hợp|chủ trì|tham mưu|đề xuất|" +
    "báo cáo|kế hoạch|phương án|triển khai|thực hiện|chấp hành|thi hành|chỉ thị|hướng dẫn|công văn|tờ trình|" +
    "thông báo|giấy mời|giấy triệu tập|triệu tập|giấy chứng nhận|xác nhận|ký xác nhận|điểm chỉ|chữ ký|con dấu|" +
    "đóng dấu|nơi nhận|lưu hồ sơ|văn thư|sinh ngày|sinh năm|giới tính|quốc tịch|dân tộc|tôn giáo|nghề nghiệp|" +
    "trình độ văn hóa|trình độ học vấn|họ và tên|họ tên|tên gọi khác|nơi ở|nơi ở hiện nay|xác minh|" +
    "xác minh nguồn tin|làm rõ|khai nhận|khai báo|thành khẩn|thành khẩn khai báo|ăn năn hối cải|hối cải|bắt giữ|" +
    "bắt người|tạm giữ người|giam giữ|nhà tạm giữ|trại tạm giam|buồng tạm giam|thăm gặp|tiếp tế|trích xuất bị can|" +
    "dẫn giải|áp giải|truy đuổi|khống chế|vô hiệu hóa|nổ súng|còng tay|phương tiện phạm tội|công cụ phạm tội|" +
    "thủ đoạn|thủ đoạn phạm tội|hành vi phạm tội|hậu quả|thiệt hại|bồi thường|bồi thường thiệt hại|" +
    "khắc phục hậu quả|trả lại tài sản|xử lý vật chứng|tiêu hủy|hoàn trả|sung công|nộp ngân sách|kho vật chứng|" +
    "chứng minh|chứng minh tội phạm|làm chứng|nhận diện|lăn tay|chỉ bản|vân tay|dấu vết|thu thập dấu vết|mẫu vật|" +
    "hóa chất|thành phần|khối lượng|hàm lượng|dương tính|âm tính|xét nghiệm|xét nghiệm ma túy|tình nghi|nghi vấn|" +
    "biểu hiện nghi vấn|kiểm tra hành chính|kiểm tra|xuất trình|giấy tờ tùy thân|giấy tờ|tùy thân|hành chính|" +
    "cưỡng chế|cưỡng chế thi hành|kháng cáo|kháng nghị|phúc thẩm|sơ thẩm|giám đốc thẩm|tái thẩm|xét xử|phiên tòa|" +
    "luận tội|bào chữa|tranh tụng|tuyên án|thi hành án|chấp hành án|đặc xá|tha tù|hòa giải|khiếu nại|tố cáo|" +
    "giải quyết khiếu nại|giải quyết tố cáo|tiếp công dân|đơn thư|kiến nghị|phản ánh|tài sản|chiếm đoạt tài sản|" +
    "trị giá|giá trị|nhãn hiệu|số khung|số máy|màu sơn|đã qua sử dụng|qua sử dụng|thu hồi|tạm dừng|tạm ngừng|" +
    "chuyển giao|tiếp nhận|bàn giao|biên bản bàn giao|biên bản giao nhận|giao nhận|bảng kê|bảng tính|bảng biểu|bảng tổng hợp|bảng thống kê|bảng chấm công|tháng giêng"
  ).split("|");
  var SYL = null, WORDS = null, FREQ = {};
  function loadDict() {
    if (SYL) return true;
    var d = root.VnDict || (typeof require !== "undefined" ? (function () { try { return require("./vn-dict.js"); } catch (e) { return null; } })() : null);
    if (!d) return false;
    SYL = {}; WORDS = {}; FREQ = {};
    d.syllables.split("|").forEach(function (x) { SYL[x] = true; });
    d.words.split("|").concat(DOMAIN_WORDS).forEach(function (x) {
      if (WORDS[x]) return;
      WORDS[x] = true;
      x.split(" ").forEach(function (y) { SYL[y] = true; FREQ[y] = (FREQ[y] || 0) + 1; });
    });
    return true;
  }
  function known(s) { return !SYL || SYL[s] === true; }
  function isWord(parts) { return !!WORDS && WORDS[parts.join(" ")] === true; }

  // Các từ đứng sát bên (không cách bởi dấu câu)
  function neighbors(tokens, i) {
    function linked(a, b) { return tokens[b] && /^[ \t ]+$/.test(tokens[b].sep); }
    var p1 = i > 0 && linked(i - 1, i) ? tokens[i - 1].lower : null;
    var p2 = p1 && i > 1 && linked(i - 2, i - 1) ? tokens[i - 2].lower : null;
    var n1 = linked(i, i + 1) ? tokens[i + 1].lower : null;
    var n2 = n1 && linked(i + 1, i + 2) ? tokens[i + 2].lower : null;
    return { p1: p1, p2: p2, n1: n1, n2: n2 };
  }
  function neighbors3(tokens, i) {
    function linked(b) { return tokens[b] && /^[ \t ]+$/.test(tokens[b].sep); }
    var p3 = i > 2 && linked(i) && linked(i - 1) && linked(i - 2) ? tokens[i - 3].lower : null;
    var n3 = linked(i + 1) && linked(i + 2) && linked(i + 3) ? tokens[i + 3].lower : null;
    return { p3: p3, n3: n3 };
  }
  // Điểm ngữ cảnh của từ c tại vị trí có các từ bên cạnh nb; trả về điểm và từ ghép tìm thấy
  function contextScore(c, nb) {
    var best = 0, phrase = null, side = 0;
    function test(parts, pts, sd) { if (pts > best && isWord(parts)) { best = pts; phrase = parts.join(" "); side = sd; } }
    if (nb.p1) test([nb.p1, c], 3, -1);
    if (nb.n1) test([c, nb.n1], 3, 1);
    if (nb.p2) test([nb.p2, nb.p1, c], 4, -1);
    if (nb.p1 && nb.n1) test([nb.p1, c, nb.n1], 4, 0);
    if (nb.n2) test([c, nb.n1, nb.n2], 4, 1);
    return { score: best, phrase: phrase, side: side };
  }

  // Mọi biến thể dấu thanh / dấu mũ của một tiếng (để tìm từ đúng khi gõ thiếu hoặc sai dấu)
  function diacriticVariants(lower) {
    var st = stripTone(lower), bases = {}, out = [], i, j, t;
    var plain = st.base;
    bases[plain] = true;
    for (i = 0; i < plain.length; i++) {
      var fam = FAMILY[plain.charAt(i)];
      if (!fam || fam === "iy") continue;
      var keys = Object.keys(bases);
      for (j = 0; j < keys.length; j++) {
        for (var f = 0; f < fam.length; f++) {
          bases[keys[j].slice(0, i) + fam.charAt(f) + keys[j].slice(i + 1)] = true;
        }
      }
    }
    Object.keys(bases).forEach(function (b) {
      for (t = 0; t < 6; t++) {
        var w = placeTone(b, t);
        if (w !== lower && out.indexOf(w) < 0 && isValidSyllable(w) && known(w)) out.push(w);
      }
    });
    return out;
  }

  // Các tiếng hay bị viết nhầm với nhau: hỏi/ngã, s/x, ch/tr, d/gi/r, l/n, n/ng, c/t
  var ONSET_SWAP = { s: ["x"], x: ["s"], ch: ["tr"], tr: ["ch"], d: ["gi", "r"], gi: ["d", "r"], r: ["d", "gi"], l: ["n"], n: ["l"] };
  // Hư từ rất hay gặp: không đoán là viết nhầm
  var COMMON = {};
  ("và là của có không được cho với các những một đã sẽ đang thì mà này đó khi để từ trong ngoài trên dưới về theo như " +
   "nếu vì do bị tại nên cũng rất chỉ còn đều lại ra vào đi đến hay hoặc nhưng thế ai gì nào sao bao cả mọi " +
   "người năm ngày tháng số ông bà anh chị em tôi họ chúng ta mình bạn " +
   "đâu nay sau trước nào rồi ra lên luôn ngay thêm chưa nhau cần hơn cùng sang qua nữa lần đây kia ấy vậy nhiều ít mới cũ " +
   "riêng chung hai ba bốn chờ tới nay xong hết vẫn cứ chính phải tự").split(" ").forEach(function (x) { if (x) COMMON[x] = true; });
  function confusables(lower, anyTone) {
    var st = stripTone(lower), out = [];
    function add(base, tone) { var w = placeTone(base, tone); if (w !== lower && out.indexOf(w) < 0 && isValidSyllable(w) && known(w)) out.push(w); }
    var tones = [st.tone];
    if (st.tone === 3) tones.push(4);
    if (st.tone === 4) tones.push(3);
    // Thiếu dấu thanh ("QUYẾT ĐINH"): chỉ đổi dấu, giữ nguyên phụ âm và vần
    if (st.tone === 0 || anyTone) for (var t6 = 0; t6 < 6; t6++) add(st.base, t6);
    var parses = splitSyllable(st.base), p = parses[0];
    if (!p) {   // tiếng ghép sai vần ("kêc"): tách phụ âm đầu theo chữ cái
      for (var oi = 0; oi < ONSETS.length; oi++) {
        if (ONSETS[oi] && st.base.indexOf(ONSETS[oi]) === 0) { p = { onset: ONSETS[oi], rhyme: st.base.slice(ONSETS[oi].length) }; break; }
      }
      if (!p) p = { onset: "", rhyme: st.base };
    }
    tones.forEach(function (t) {
      add(st.base, t);
      if (!p) return;
      (ONSET_SWAP[p.onset] || []).forEach(function (o) {
        var rhyme = p.rhyme;
        if (o === "gi" && rhyme.charAt(0) === "i") rhyme = rhyme.slice(1);
        add(o + rhyme, t);
      });
      var r = p.rhyme, on = p.onset === "qu" ? "q" : p.onset;
      if (/[^n]n$/.test(r) || r === "n") add(on + r + "g", t);
      if (/ng$/.test(r)) add(on + r.slice(0, -1), t);
      if (/[^c]c$/.test(r)) { add(on + r.slice(0, -1) + "t", t); add(on + r + "h", t); }
      if (/t$/.test(r)) { add(on + r.slice(0, -1) + "c", t); add(on + r.slice(0, -1) + "ch", t); }
      if (/ch$/.test(r)) { add(on + r.slice(0, -2) + "t", t); add(on + r.slice(0, -2) + "c", t); }
    });
    return out;
  }

  // ---------------------------------------------------------------
  // 9. Kiểm tra cả đoạn văn
  // ---------------------------------------------------------------
  function checkText(text, opts) {
    opts = opts || {};
    text = nfc(text);
    var useDict = opts.useDict !== false && loadDict();
    var tokens = tokenize(text);
    var issues = [], byKey = {}, cache = {}, covered = {};
    var i, k;

    // Cụm từ hay sai (chỉ xét cụm có tiếng đầu xuất hiện trong văn bản)
    var present = {};
    for (i = 0; i < tokens.length; i++) present[tokens[i].lower] = true;
    COMMON_ERRORS.forEach(function (ce) {
      var parts = ce[0].split(" ");
      if (present[parts[0]] !== true) return;
      for (i = 0; i + parts.length <= tokens.length; i++) {
        var ok = true;
        for (k = 0; k < parts.length; k++) {
          var t = tokens[i + k];
          if (t.lower !== parts[k] || (k > 0 && !/^\s+$/.test(t.sep))) { ok = false; break; }
        }
        if (!ok) continue;
        for (k = 0; k < parts.length; k++) covered[i + k] = true;
        var key = "p:" + ce[0];
        if (!byKey[key]) {
          var last = tokens[i + parts.length - 1];
          var found = text.slice(tokens[i].index, last.index + last.word.length);
          byKey[key] = { kind: "phrase", word: found, search: ce[0], pos: tokens[i].index,
            reason: ce[2] || "Cụm từ này hay bị viết sai", suggestions: [applyCase(found, ce[1])],
            replacement: ce[1], confident: true, count: 0 };
          issues.push(byKey[key]);
        }
        byKey[key].count++;
      }
    });

    // Từng tiếng: lỗi ghép vần + tiếng không có trong từ điển
    var scores = {};   // điểm ngữ cảnh cộng dồn cho từng gợi ý, theo từng lỗi
    for (i = 0; i < tokens.length; i++) {
      if (covered[i]) continue;
      var tk = tokens[i], wkey = "w:" + tk.lower, nb = neighbors(tokens, i);
      var r;
      if (byKey[wkey]) { byKey[wkey].count++; r = byKey[wkey]._raw; }
      else {
        if (cache.hasOwnProperty(tk.word)) continue;
        r = checkWord(tk.word, opts);
        if (!r && useDict) r = unknownWord(tk, nb, opts, caseFree(tokens, i));
        if (!r) { cache[tk.word] = false; continue; }
        r._cands = [];
        r.suggestions.forEach(function (s) { var l = s.toLowerCase(); if (r._cands.indexOf(l) < 0) r._cands.push(l); });
        if (useDict && r.code !== "telex") {
          diacriticVariants(tk.lower).forEach(function (v) { if (r._cands.indexOf(v) < 0) r._cands.push(v); });
          editCandidates(tk.lower, stripTone(tk.lower)).forEach(function (v) { if (r._cands.indexOf(v) < 0) r._cands.push(v); });
          confusables(tk.lower, true).forEach(function (v) { if (r._cands.indexOf(v) < 0) r._cands.push(v); });
        }
        byKey[wkey] = { kind: "word", word: tk.word, search: tk.lower, pos: tk.index, reason: r.reason,
          suggestions: r.suggestions, confident: r.confident, code: r.code, count: 1, _raw: r };
        issues.push(byKey[wkey]);
        scores[wkey] = {};
      }
      if (useDict) {
        r._cands.forEach(function (c) {
          var cs = contextScore(c, nb);
          var cur = scores[wkey][c] || { score: 0, phrase: null };
          cur.score += cs.score;
          if (cs.phrase && !cur.phrase) cur.phrase = cs.phrase;
          scores[wkey][c] = cur;
        });
      }
    }

    // Sắp xếp gợi ý theo ngữ cảnh
    if (useDict) {
      issues.forEach(function (is) {
        if (is.kind !== "word") return;
        var r = is._raw, sc = scores["w:" + is.search] || {};
        var ranked = r._cands.filter(function (c) { return known(c) && (c.length > 1 || is.search.length <= 1); }).map(function (c, idx) {
          var x = sc[c] || { score: 0 };
          return { c: c, score: x.score, phrase: x.phrase, idx: idx };
        });
        ranked.sort(function (a, b) {
          return b.score - a.score || (r.code === "unknown" ? (FREQ[b.c] || 0) - (FREQ[a.c] || 0) : 0) || a.idx - b.idx;
        });
        if (!ranked.length) return;
        var top = ranked[0];
        var withCtx = ranked.filter(function (x) { return x.score > 0; });
        var list = withCtx.length ? withCtx : ranked;
        is.suggestions = list.slice(0, 4).map(function (x) { return applyCase(is.word, x.c); });
        if (top.score > 0) {
          is.reason += ". Theo từ bên cạnh, nên là “" + top.phrase + "”";
          is.confident = withCtx.length === 1 || withCtx[0].score > withCtx[1].score * 1.5;
        } else if (r.code === "unknown") {
          is.confident = false;
        }
      });
    }

    // Tiếng đúng chính tả nhưng có thể dùng nhầm (dựa vào từ bên cạnh)
    if (useDict && opts.context !== false) {
      for (i = 0; i < tokens.length; i++) {
        if (covered[i]) continue;
        var t0 = tokens[i];
        if (byKey["w:" + t0.lower] || !caseFree(tokens, i)) continue;
        if (opts.userDict && opts.userDict[t0.lower]) continue;
        if (!known(t0.lower) || COMMON[t0.lower]) continue;
        var nb0 = neighbors(tokens, i);
        if (!nb0.p1 && !nb0.n1) continue;
        if (contextScore(t0.lower, nb0).score > 0) continue;
        // Từ bên cạnh tự nó đã ghép thành từ với từ khác thì bỏ qua
        // (trừ khi từ khác đó lại đã ghép với từ xa hơn: "hình sự | chủ chì")
        var full = neighbors3(tokens, i), nbAll = nb0, tri = null;
        // Ghép được cụm 3 tiếng với từ bên cạnh ("người làm chứng") thì ưu tiên, không xét bước bỏ từ bên cạnh
        confusables(t0.lower).forEach(function (v) {
          var cs = contextScore(v, nbAll);
          if (cs.score >= 4 && (!tri || cs.score > tri.score)) tri = { v: v, score: cs.score, phrase: cs.phrase, side: cs.side };
        });
        if (nb0.p1 && nb0.p2 && isWord([nb0.p2, nb0.p1]) && !(full.p3 && isWord([full.p3, nb0.p2])))
          nb0 = { p1: null, p2: null, n1: nb0.n1, n2: nb0.n2 };
        if (nb0.n1 && nb0.n2 && isWord([nb0.n1, nb0.n2]) && !(full.n3 && isWord([nb0.n2, full.n3])))
          nb0 = { p1: nb0.p1, p2: nb0.p2, n1: null, n2: null };
        if (!tri && !nb0.p1 && !nb0.n1) continue;
        var best = tri;
        confusables(t0.lower).forEach(function (v) {
          var cs = contextScore(v, nb0);
          if (cs.score >= 3 && (!best || cs.score > best.score)) best = { v: v, score: cs.score, phrase: cs.phrase, side: cs.side };
        });
        if (!best) continue;
        var a = best.side < 0 ? i - 1 : i, b = best.side > 0 ? i + 1 : i;
        if (best.side === 0) { a = i - 1; b = i + 1; }
        var spanText = text.slice(tokens[a].index, tokens[b].index + tokens[b].word.length);
        var fixed = "";
        for (k = a; k <= b; k++) {
          if (k > a) fixed += tokens[k].sep;
          fixed += k === i ? applyCase(t0.word, best.v) : tokens[k].word;
        }
        var ckey = "c:" + spanText.toLowerCase();
        if (byKey[ckey]) { byKey[ckey].count++; continue; }
        byKey[ckey] = { kind: "phrase", word: spanText, search: spanText.toLowerCase(), pos: tokens[a].index,
          reason: "Có thể viết nhầm: “" + best.phrase + "” mới là từ có trong từ điển. Kiểm tra lại theo nghĩa câu.",
          suggestions: [fixed], replacement: fixed.toLowerCase(), confident: false, code: "context", count: 1 };
        issues.push(byKey[ckey]);
      }
    }

    // Tiếng hay gõ nhầm dấu hỏi/ngã (đả → đã, vẩn → vẫn...)
    for (i = 0; i < tokens.length; i++) {
      var ts = TONE_SLIPS[tokens[i].lower];
      if (!ts || covered[i] || byKey["w:" + tokens[i].lower] || !caseFree(tokens, i)) continue;
      var nbs = neighbors(tokens, i);
      if ((nbs.n1 && (" " + ts[1] + " ").indexOf(" " + nbs.n1 + " ") >= 0) || (nbs.p1 && (" " + ts[2] + " ").indexOf(" " + nbs.p1 + " ") >= 0)) continue;
      var j2 = nbs.n1 ? i + 1 : i;
      var span = text.slice(tokens[i].index, tokens[j2].index + tokens[j2].word.length);
      var fixedS = applyCase(tokens[i].word, ts[0]) + (j2 > i ? tokens[j2].sep + tokens[j2].word : "");
      var tkey = "t:" + span.toLowerCase();
      if (byKey[tkey]) { byKey[tkey].count++; continue; }
      byKey[tkey] = { kind: "phrase", word: span, search: span.toLowerCase(), pos: tokens[i].index,
        reason: "Hay gõ nhầm dấu hỏi/ngã: “" + tokens[i].lower + "” → “" + ts[0] + "”",
        suggestions: [fixedS], replacement: fixedS.toLowerCase(), confident: true, code: "tone", count: 1 };
      issues.push(byKey[tkey]);
    }

    // Lặp từ: "của của", "được được"
    for (i = 1; i < tokens.length; i++) {
      var a0 = tokens[i - 1], b0 = tokens[i];
      if (a0.lower !== b0.lower || !/^[ \t ]+$/.test(b0.sep)) continue;
      if (REPEAT_OK[a0.lower] || (useDict && isWord([a0.lower, b0.lower]))) continue;
      if (!useDict && !NO_REPEAT[a0.lower]) continue;
      var dspan = text.slice(a0.index, b0.index + b0.word.length);
      var dkey = "d:" + dspan.toLowerCase();
      if (byKey[dkey]) { byKey[dkey].count++; continue; }
      byKey[dkey] = { kind: "dup", word: dspan, search: dspan, pos: a0.index,
        reason: "Lặp từ “" + a0.word + "” hai lần liền nhau", suggestions: [a0.word], replacement: a0.word,
        confident: true, code: "dup", count: 1, matchCase: true, wholeWord: false };
      issues.push(byKey[dkey]);
    }

    // Dấu câu và khoảng trắng
    if (opts.punct !== false) punctIssues(text).forEach(function (p) {
      var pkey = "s:" + p.word;
      if (byKey[pkey]) { byKey[pkey].count++; return; }
      byKey[pkey] = p;
      issues.push(p);
    });

    issues.forEach(function (is) { delete is._raw; });
    issues.sort(function (a, b) { return a.pos - b.pos; });
    return issues;
  }

  // Từ láy, từ lặp hợp lệ (không báo lặp từ)
  var REPEAT_OK = {};
  ("ai ngày đâu người nhà từ dần thường chầm khe rì nhè hồi lần cùng ta đời năm tháng mãi xa tận đủ rất hơi " +
   "vừa sát bao các nhiều mỗi ông bà cô chú bác anh chị em con cháu thật đều tầng lớp hàng loạt từng").split(" ").forEach(function (x) { if (x) REPEAT_OK[x] = true; });
  // Hư từ không bao giờ đứng lặp (dùng khi không có từ điển)
  var NO_REPEAT = {};
  "của và các những được đã đang sẽ trong với tại theo cho để bị từ về là một này đó khi nếu thì mà như đến do vì nên".split(" ").forEach(function (x) { NO_REPEAT[x] = true; });

  // Lỗi dấu câu, khoảng trắng: "nhận ,sau" → "nhận, sau"; "can.Sau" → "can. Sau"; "( ông A )" → "(ông A)"
  function punctIssues(text) {
    var L = LETTER_CLASS, out = [], m;
    var W = "[" + L + "0-9]+";
    var rules = [
      // dấu cách trước dấu câu (có thể kèm thiếu dấu cách sau)
      { re: new RegExp("(" + W + "[)”\"]?)([ \t ]+)([,;:!?])(?:([ \t ]*)(" + W + "))?", "g"),
        fix: function (m) { return m[1] + m[3] + (m[5] ? " " + m[5] : ""); },
        why: "Thừa dấu cách trước dấu câu" },
      { re: new RegExp("(" + W + ")([ \t ]+)(\\.)(?=[ \t ]*(?:$|[\\r\\n]|[A-ZÀ-Ỹ]))", "g"),
        fix: function (m) { return m[1] + "."; }, why: "Thừa dấu cách trước dấu chấm" },
      // thiếu dấu cách sau dấu phẩy, chấm phẩy, hai chấm (trước chữ)
      { re: new RegExp("(" + W + ")([,;:])([" + L + "]+)", "g"),
        fix: function (m) { return m[1] + m[2] + " " + m[3]; }, why: "Thiếu dấu cách sau dấu câu",
        skip: function (m) { return /^[0-9]+$/.test(m[1]) && m[2] === ":" ; } },
      // thiếu dấu cách sau dấu chấm cuối câu: "can.Sau"
      { re: new RegExp("([a-zà-ỹđ]{2,})(\\.)([A-ZÀ-ỸĐ][a-zà-ỹđ]+)", "g"),
        fix: function (m) { return m[1] + ". " + m[3]; }, why: "Thiếu dấu cách sau dấu chấm" },
      // dấu cách sát bên trong ngoặc
      { re: new RegExp("\\(([ \t ]+)(" + W + ")", "g"), fix: function (m) { return "(" + m[2]; }, why: "Thừa dấu cách sau dấu mở ngoặc" },
      { re: new RegExp("(" + W + ")([ \t ]+)\\)", "g"), fix: function (m) { return m[1] + ")"; }, why: "Thừa dấu cách trước dấu đóng ngoặc" }
    ];
    rules.forEach(function (r) {
      r.re.lastIndex = 0;
      while ((m = r.re.exec(text)) !== null) {
        if (r.skip && r.skip(m)) continue;
        var w = m[0];
        if (/https?|www|@/.test(text.slice(Math.max(0, m.index - 30), m.index + w.length + 5))) continue;
        out.push({ kind: "punct", word: w, search: w, pos: m.index, reason: r.why, suggestions: [r.fix(m)],
          replacement: r.fix(m), confident: true, code: "punct", count: 1, matchCase: true, wholeWord: false });
      }
    });
    return out;
  }

  // Tiếng ghép đúng luật nhưng không có trong từ điển (VD: "khong", "nguoi", "vịêc")
  function unknownWord(tk, nb, opts, free) {
    var w = tk.word, lower = tk.lower;
    if (known(lower) || WHITELIST[lower] || (opts.userDict && opts.userDict[lower])) return null;
    if (lower.length < 2) return null;
    var hasVn = VN_SPECIAL.test(lower);
    if (w.length >= 2 && w === w.toUpperCase() && !hasVn) return null;      // viết tắt
    if (w.charAt(0) !== w.charAt(0).toLowerCase() && !(free && isValidSyllable(lower))) return null;  // tên riêng
    var cands = diacriticVariants(lower);
    confusables(lower, true).forEach(function (c) { if (cands.indexOf(c) < 0) cands.push(c); });
    if (!hasVn && /(.)\1/.test(lower)) {                                     // gõ lặp chữ: "trongg"
      var one = lower.replace(/(.)\1+/g, "$1");
      if (known(one) && cands.indexOf(one) < 0) cands.unshift(one);
      if (known(one)) return { word: w, code: "double", reason: "Gõ lặp chữ", suggestions: [applyCase(w, one)], confident: true };
    }
    var best = 0;
    cands.forEach(function (c) { var s = contextScore(c, nb).score; if (s > best) best = s; });
    if (!hasVn && best < 3) {
      var nearVn = [nb.p1, nb.n1].some(function (x) { return x && VN_SPECIAL.test(x); });
      if (!nearVn) return null;
    }
    if (!cands.length) return null;
    cands.sort(function (a, b) { return (FREQ[b] || 0) - (FREQ[a] || 0); });
    return { word: w, code: "unknown", reason: hasVn ? "Không có trong từ điển tiếng Việt" : "Thiếu dấu",
      suggestions: cands.slice(0, 5).map(function (c) { return applyCase(w, c); }), confident: false };
  }

  var api = {
    checkText: checkText, checkWord: checkWord, isValidSyllable: isValidSyllable,
    placeTone: placeTone, stripTone: stripTone, telexDecode: telexDecode,
    applyCase: applyCase, nfc: nfc, tokenize: tokenize, loadDict: loadDict,
    LETTER_CLASS: LETTER_CLASS, COMMON_ERRORS: COMMON_ERRORS
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VnChecker = api;
})(this);
