/*
 * app.js — Giao diện add-in "Rà Soát Văn Bản" cho Microsoft Word
 *   - Kiểm tra chính tả nhanh (luật chính tả, offline)
 *   - Kiểm tra chính tả bằng AI (Claude API)
 *   - Rà soát căn cứ pháp lý (kiểm tra hình thức offline + AI tra cứu web)
 *   - Dạy AI ghi nhớ: lưu điều người dùng dạy, tự nhắc khi văn bản viết khác (memory-checker.js)
 * Viết bằng JavaScript ES5 để chạy được trên cả Word 2016/2019 và Microsoft 365.
 */
(function () {
  "use strict";

  var P = window.Promise || (window.OfficeExtension && window.OfficeExtension.Promise);
  var KEYS = { apiKey: "vnspell.apiKey", model: "vnspell.reviewModel", legalModel: "vnspell.legalModel",
    dict: "vnspell.userDict", skip: "vnspell.skipForeign", format: "vnspell.format", usage: "vnspell.usage", memory: "vnspell.memory", memoryOps: "vnspell.memoryOps", ghRepo: "vnspell.ghRepo", ghToken: "vnspell.ghToken" };
  var BILLING_URL = "https://platform.claude.com/settings/billing";
  var HELP_URL = "https://github.com/Huybinh1991/chinh-ta-viet#readme";
  var COLORS = { word: "Yellow", phrase: "Yellow", dup: "Yellow", punct: "Yellow", ai: "Turquoise", aiwhole: "#00FF00", deadline: "#FFC000", legal: "Pink", legalai: "Pink", format: "Yellow", memory: "Yellow" };
  var TAGS = { word: "Chính tả", phrase: "Từ hay sai", dup: "Lặp từ", punct: "Dấu câu", ai: "AI", aiwhole: "AI tổng thể", deadline: "Thời hạn tố tụng", legal: "Kiểm tra hình thức", legalai: "AI tra cứu", format: "Thể thức", memory: "Đã dạy" };
  var GROUPS = { memory: -1, word: 0, phrase: 0, dup: 0, punct: 0, ai: 0, aiwhole: 1, deadline: 2, format: 3, legal: 4, legalai: 4 };
  var GROUP_TITLES = { "-1": "Khác với điều bạn đã dạy", 0: "Lỗi câu chữ", 1: "Lỗi tổng thể (AI đối chiếu cả văn bản)", 2: "Thời hạn tố tụng", 3: "Thể thức văn bản", 4: "Căn cứ pháp lý" };
  var MM = 2.8346, CM = 28.3465;
  var STATUS = {
    sai: { label: "✗ Sai", cls: "st-bad", order: 0 },
    het_hieu_luc: { label: "⌛ Hết hiệu lực", cls: "st-old", order: 1 },
    canh_bao: { label: "⚠ Cần xem lại", cls: "st-warn", order: 2 },
    can_kiem_tra: { label: "? Chưa xác minh được", cls: "st-unk", order: 3 },
    luu_y: { label: "ℹ Lưu ý", cls: "st-info", order: 4 },
    dung: { label: "✓ Đúng", cls: "st-ok", order: 5 }
  };
  var SPELL_CHUNK = 3500;
  var LEGAL_MAX_SENTENCES = 40;
  var MEMORY_MAX = 200, REMIND_DELAY = 3000;

  // Rà soát toàn diện bằng AI: gửi CẢ văn bản (các đoạn được đánh số) để AI đối chiếu giữa các phần
  var REVIEW_PART = 6000, REVIEW_PARALLEL = 4;
  var AI_TYPES = {
    chinh_ta: ["Chính tả", 0], dung_tu: ["Dùng từ", 0], ngu_phap: ["Ngữ pháp", 0], dau_cau: ["Dấu câu", 0],
    nhat_quan: ["Không thống nhất", 1], so_lieu: ["Số liệu, ngày tháng", 1], danh_so: ["Đánh số", 1],
    tham_chieu: ["Dẫn chiếu nội bộ", 1], mau_thuan: ["Mâu thuẫn", 1], thieu_thua: ["Thiếu / thừa", 1], da_day: ["Khác điều đã dạy", 1], khac: ["Khác", 1]
  };
  var SEVERITY = { loi: { label: "Lỗi", cls: "st-bad" }, nen_sua: { label: "Nên sửa", cls: "st-warn" }, goi_y: { label: "Gợi ý", cls: "st-info" } };
  var REVIEW_PROMPT =
    "Bạn là chuyên viên soát xét văn bản hành chính, pháp lý tiếng Việt nhiều kinh nghiệm (văn bản của cơ quan nhà nước, lực lượng Công an nhân dân). " +
    "Người dùng gửi TOÀN BỘ một văn bản; mỗi đoạn có số thứ tự dạng [12] ở đầu (số này không thuộc văn bản).\n" +
    "Hãy đọc hết văn bản rồi soát lỗi ở HAI tầng:\n" +
    "A. Lỗi trong câu: chính tả, gõ phím, sai dấu thanh; dùng sai từ, nhầm từ gần âm (sát nhập/sáp nhập, chuẩn đoán/chẩn đoán, yếu điểm/điểm yếu...); " +
    "câu sai ngữ pháp, thiếu thành phần, tối nghĩa hoặc hiểu được hai nghĩa; dấu câu sai hoặc thiếu; lặp từ thừa.\n" +
    "B. Lỗi tổng thể (so sánh giữa các phần của văn bản) — đây là phần QUAN TRỌNG NHẤT:\n" +
    "1. nhat_quan: cùng một người, cơ quan, địa danh, chức danh, thuật ngữ, tên văn bản, chữ viết tắt nhưng viết khác nhau ở các chỗ; " +
    "chữ viết tắt chưa được giải thích ở lần dùng đầu; cách gọi, ngôi xưng không thống nhất.\n" +
    "2. so_lieu: số liệu mâu thuẫn giữa các phần; tổng không khớp các thành phần; số viết bằng số và bằng chữ không khớp; " +
    "ngày tháng vô lý (ngày có hiệu lực trước ngày ký, thời hạn đã qua so với ngày văn bản, thứ không khớp ngày); tuổi, năm sinh, khoảng thời gian không khớp.\n" +
    "3. danh_so: Phần, Chương, Mục, Điều, khoản, điểm; mục I, II hay 1, 2 hay a, b bị nhảy số, trùng số, sai thứ tự.\n" +
    "4. tham_chieu: dẫn chiếu nội bộ (\"Điều 5\", \"khoản 2 Điều này\", \"mục II\", \"Phụ lục 1\", \"nêu trên\") trỏ tới phần không có hoặc sai nội dung; " +
    "\"Nơi nhận: Như Điều 3\" mà Điều 3 không nêu đối tượng thi hành.\n" +
    "5. mau_thuan: hai phần nói trái nhau; trích yếu hoặc tiêu đề không khớp nội dung; kết luận, đề xuất không khớp phần phân tích; " +
    "người ký, thẩm quyền ký không khớp với cơ quan ban hành.\n" +
    "6. thieu_thua: thiếu thành phần cần có theo loại văn bản (khi nhận diện được loại), đoạn lặp lại nội dung, câu bỏ dở.\n" +
    "Quy tắc:\n" +
    "- Không sửa văn phong khi câu đã đúng, không viết lại cả đoạn. Cách viết i/y (lý/lí) và vị trí dấu (hòa/hoà) đều được chấp nhận. " +
    "Không sửa tên riêng nếu cả văn bản chỉ có một cách viết.\n" +
    "- Không đánh giá hiệu lực của văn bản pháp luật được viện dẫn (đã có chức năng riêng).\n" +
    "- Cách tính thời hạn: trong văn bản tố tụng hình sự (tạm giữ, tạm giam, điều tra, truy tố, xét xử, gia hạn...) áp dụng Điều 134 Bộ luật Tố tụng hình sự 2015: " +
    "thời hạn tính bằng tháng thì 01 tháng là 30 ngày (KHÔNG tính theo tháng dương lịch); thời hạn tạm giữ, tạm giam hết vào ngày kết thúc ghi trong lệnh, quyết định. " +
    "Văn bản thuộc lĩnh vực khác thì theo luật của lĩnh vực đó; không chắc thì chỉ đặt muc_do \"goi_y\". " +
    "Chỉ báo sai thời hạn khi chênh từ 2 ngày trở lên; chênh 1 ngày (do cách đếm ngày đầu, ngày cuối) thì đặt \"goi_y\". " +
    "Khi báo lỗi thời hạn phải ghi phép tính trong giai_thich (ví dụ: 2 tháng = 60 ngày, đối chiếu với số ngày trong BẢNG TÍNH NGÀY).\n" +
    "- Nếu có khối BẢNG TÍNH NGÀY do máy tính sẵn thì mọi số ngày giữa hai mốc và thứ trong tuần phải lấy theo bảng đó, không tự tính lại.\n" +
    "- Chỉ báo điều có căn cứ trong văn bản. Nghi ngờ nhưng không chắc thì đặt muc_do \"goi_y\".\n" +
    "Cách làm: trước hết lập bảng kê thật ngắn (tối đa 20 dòng, chỉ ghi những gì cần đối chiếu) trong thẻ <bang_ke></bang_ke>: các tên người, cơ quan, thuật ngữ, chữ viết tắt và mọi cách viết của chúng; " +
    "các con số, ngày tháng quan trọng; cấu trúc đánh số; các dẫn chiếu nội bộ. Rồi đối chiếu và trả kết quả trong thẻ <ketqua> bằng JSON hợp lệ:\n" +
    "<ketqua>{\"tong_quan\":\"...\",\"loi\":[{\"doan\":12,\"loai\":\"nhat_quan\",\"muc_do\":\"loi\",\"sai\":\"...\",\"sua\":\"...\",\"giai_thich\":\"...\",\"lien_quan\":{\"doan\":3,\"trich\":\"...\"}}]}</ketqua>\n" +
    "- tong_quan: 2–4 câu nhận xét chung về văn bản, nêu vấn đề lớn nhất.\n" +
    "- doan: số đoạn có lỗi.\n" +
    "- loai: một trong chinh_ta, dung_tu, ngu_phap, dau_cau (tầng A); nhat_quan, so_lieu, danh_so, tham_chieu, mau_thuan, thieu_thua (tầng B).\n" +
    "- muc_do: \"loi\" (sai rõ ràng), \"nen_sua\" hoặc \"goi_y\".\n" +
    "- sai: chép NGUYÊN VĂN từ đoạn đó, đúng từng ký tự và chữ hoa/thường, không kèm số [n]; đủ dài để chỉ khớp một chỗ (thường 2–8 từ, tối đa 30 từ).\n" +
    "- sua: đoạn thay cho \"sai\" (chỉ đổi phần cần sửa, giữ nguyên phần còn lại); để \"\" nếu không sửa được bằng cách thay chữ.\n" +
    "- giai_thich: tiếng Việt, dưới 40 từ; với lỗi tầng B phải nói rõ đối chiếu với chỗ nào.\n" +
    "- lien_quan: chỗ dùng để đối chiếu (đoạn khác bị mâu thuẫn hoặc viết khác), \"trich\" chép nguyên văn; bỏ trường này nếu không có.\n" +
    "Sắp xếp loi theo thứ tự đoạn; tối đa 80 lỗi, ưu tiên lỗi nghiêm trọng. Không có lỗi thì \"loi\":[].";

  function legalPrompt() {
    var d = new Date();
    var today = d.getDate() + "/" + (d.getMonth() + 1) + "/" + d.getFullYear();
    return "Bạn là chuyên viên pháp chế Việt Nam, chuyên rà soát việc viện dẫn văn bản quy phạm pháp luật. Hôm nay là ngày " + today + ".\n" +
      "Người dùng gửi các câu được đánh số [1], [2]... trích từ một văn bản. Với MỖI trích dẫn văn bản pháp luật trong các câu đó " +
      "(tên văn bản, số hiệu, ngày ban hành, điều, khoản, điểm), hãy DÙNG CÔNG CỤ TÌM KIẾM WEB để xác minh, ưu tiên nguồn chính thống: " +
      "vbpl.vn, congbao.chinhphu.vn, chinhphu.vn, quochoi.vn, moj.gov.vn, sau đó mới tới thuvienphapluat.vn, luatvietnam.vn.\n" +
      "Cần kiểm tra:\n" +
      "1. Văn bản có tồn tại không; tên, loại văn bản, số hiệu, ngày ban hành, cơ quan ban hành có đúng không.\n" +
      "2. Văn bản còn hiệu lực tại ngày hôm nay không; nếu đã bị thay thế hoặc sửa đổi thì bởi văn bản nào, từ ngày nào.\n" +
      "3. Điều/khoản/điểm được dẫn có tồn tại không, và nội dung có đúng với ý mà câu văn đang viện dẫn không.\n" +
      "Quy tắc: không dựa vào trí nhớ khi có thể tra cứu; không bịa số hiệu hay nội dung. Không tìm được nguồn xác thực thì đánh giá " +
      "\"can_kiem_tra\". Nếu câu văn nói rõ sự việc xảy ra khi luật cũ còn hiệu lực thì dẫn luật cũ không phải là lỗi. " +
      "Trích dẫn tới chính văn bản đang soạn (\"Luật này\", \"Nghị định này\") thì bỏ qua.\n" +
      "Sau khi tra cứu xong, KẾT THÚC câu trả lời bằng đúng một khối sau (JSON hợp lệ):\n" +
      "<ketqua>{\"ket_qua\":[{\"cau\":1,\"trich_dan\":\"...\",\"danh_gia\":\"dung\",\"nhan_xet\":\"...\",\"goi_y\":\"\",\"nguon\":[\"https://...\"]}]}</ketqua>\n" +
      "- cau: số thứ tự câu.\n" +
      "- trich_dan: chép NGUYÊN VĂN phần trích dẫn trong câu, đúng từng ký tự (ví dụ \"khoản 2 Điều 468 Bộ luật Dân sự 2015\").\n" +
      "- danh_gia: một trong \"dung\", \"sai\", \"het_hieu_luc\", \"can_kiem_tra\".\n" +
      "- nhan_xet: tiếng Việt, dưới 60 từ, nói rõ đúng/sai ở điểm nào, văn bản nào thay thế (nếu có).\n" +
      "- goi_y: đoạn viết đúng để thay cho trich_dan; để \"\" nếu trích dẫn đúng hoặc chưa chắc.\n" +
      "- nguon: 1–3 đường link đã dùng để xác minh.\n" +
      "Mọi trích dẫn đều phải có mặt trong ket_qua, kể cả trích dẫn đúng.";
  }

  var state = { issues: [], busy: false, adapter: null, nextId: 1, canComment: false, inWord: false, memIgnored: {} };

  // ------------------------------------------------------------------
  // Tiện ích
  // ------------------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  function store(key, value) {
    try {
      if (value === undefined) return window.localStorage.getItem(key);
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch (e) { /* bộ nhớ bị chặn */ }
    return null;
  }
  function loadDict() {
    try { return JSON.parse(store(KEYS.dict) || "{}") || {}; } catch (e) { return {}; }
  }
  function saveDict(d) { store(KEYS.dict, JSON.stringify(d)); }
  function skipForeign() { return store(KEYS.skip) !== "0"; }
  function trim(s) { return String(s == null ? "" : s).replace(/^\s+|\s+$/g, ""); }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(label, cls, onClick) {
    var b = el("button", cls, label);
    b.onclick = onClick;
    return b;
  }
  function setStatus(msg, kind) {
    var s = $("status");
    s.textContent = msg || "";
    s.className = kind || "";
    s.style.display = msg ? "block" : "none";
  }
  function setBusy(b) {
    state.busy = b;
    var ids = ["btnQuick", "btnAI", "btnLegal", "btnFmtCheck", "btnFmtApply", "btnFixAll", "btnClear", "btnCredit", "btnDeadline", "btnSummary", "btnAsk", "btnTeach"];
    for (var i = 0; i < ids.length; i++) $(ids[i]).disabled = b;
    // Nút vừa bấm hiện vòng xoay "Đang chạy…"
    var tiles = document.querySelectorAll(".tile.running");
    for (var k = 0; k < tiles.length; k++) tiles[k].className = tiles[k].className.replace(/\s*running/g, "");
    if (b && state.lastTile) state.lastTile.className += " running";
    if (!b) state.lastTile = null;
  }
  // Nhớ nút chức năng người dùng vừa bấm (để hiện trạng thái đang chạy)
  function trackTiles() {
    document.addEventListener("click", function (e) {
      var t = e.target;
      while (t && t !== document.body) {
        if (t.className && typeof t.className === "string" && /(^|\s)tile(\s|$)/.test(t.className)) { state.lastTile = t; return; }
        if (t.id === "quickAsk" || t.id === "btnAsk" || t.id === "qaInput") { state.lastTile = $("btnAsk"); return; }
        t = t.parentNode;
      }
    }, true);
  }
  // Nhãn trên nút AI: "AI" khi đã có API key, "Cần API key" khi chưa
  function refreshAiPills() {
    var hasKey = !!store(KEYS.apiKey);
    var pills = document.querySelectorAll(".pill.ai, .pill.nokey");
    for (var i = 0; i < pills.length; i++) {
      pills[i].className = "pill " + (hasKey ? "ai" : "nokey");
      pills[i].textContent = hasKey ? "AI" : "Cần key";
      pills[i].title = hasKey ? "Dùng AI (tốn một ít phí API)" : "Vào Cài đặt để nhập API key";
    }
  }
  // Ô trên đầu cho biết đang kiểm tra cả văn bản hay chỉ đoạn đang chọn
  function showScope(selected) {
    var sc = $("scope");
    if (!sc) return;
    var lbl = sc.getElementsByTagName("span")[0] || sc;
    lbl.textContent = selected ? "Đoạn đang chọn" : "Cả văn bản";
    sc.className = "scope" + (selected ? " sel" : "");
  }
  function watchScope(inWord) {
    if (!inWord) {
      var t = $("demoText"), upd = function () { showScope(t.value.substring(t.selectionStart, t.selectionEnd).replace(/\s/g, "").length > 1); };
      t.onselect = t.onkeyup = t.onmouseup = t.onblur = upd;
      return;
    }
    var timer = null;
    function check() {
      Word.run(function (ctx) {
        var sel = ctx.document.getSelection();
        sel.load("text");
        return ctx.sync().then(function () { showScope((sel.text || "").replace(/\s/g, "").length > 1); });
      }).then(null, function () { /* bỏ qua */ });
    }
    try {
      Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, function () {
        if (timer) clearTimeout(timer);
        timer = setTimeout(check, 350);
        scheduleRemind();
      });
      check();
    } catch (e) { /* Word cũ không hỗ trợ: giữ "Cả văn bản" */ }
  }
  function errText(e) { return (e && (e.message || e.toString())) || "Lỗi không rõ"; }
  function isLetter(ch) { return new RegExp("[" + VnChecker.LETTER_CLASS + "]").test(ch || ""); }
  function openIssues() { return state.issues.filter(function (i) { return !i.done; }); }
  function isLegal(is) { return is.kind === "legal" || is.kind === "legalai" || is.kind === "format" || is.kind === "deadline" || is.kind === "memory"; }
  function fmtSettings() {
    var d = FormatChecker.DEFAULTS, saved = {};
    try { saved = JSON.parse(store(KEYS.format) || "{}") || {}; } catch (e) { saved = {}; }
    var st = JSON.parse(JSON.stringify(d));
    Object.keys(saved).forEach(function (k) { st[k] = saved[k]; });
    return st;
  }
  function supports(set, ver) {
    try { return !!(window.Office && Office.context && Office.context.requirements.isSetSupported(set, ver)); } catch (e) { return false; }
  }
  function needsMark(is) { return !!is.search && !(is.status === "dung") && !/[\r\n\u000b\u0007]/.test(is.search); }

  function sequence(items, fn) {
    var p = P.resolve();
    items.forEach(function (item, idx) { p = p.then(function () { return fn(item, idx); }); });
    return p;
  }

  function openLink(url) {
    try {
      if (window.Office && Office.context && Office.context.ui && Office.context.ui.openBrowserWindow) {
        Office.context.ui.openBrowserWindow(url);
        return;
      }
    } catch (e) { /* bỏ qua */ }
    window.open(url, "_blank");
  }

  // ------------------------------------------------------------------
  // Làm việc với văn bản Word
  // ------------------------------------------------------------------
  function escapeSearch(s) { return s.replace(/\^/g, "^^"); }
  function searchOptions(issue) { return { matchCase: !!issue.matchCase, matchWholeWord: issue.wholeWord !== false }; }
  function sameText(a, b, matchCase) {
    a = VnChecker.nfc(a); b = VnChecker.nfc(b);
    return matchCase ? a === b : a.toLowerCase() === b.toLowerCase();
  }
  // Văn bản gõ bằng bảng mã "Unicode tổ hợp" (dấu tách rời): thử tìm thêm dạng tách dấu
  function altText(s) { var d = s && s.normalize ? s.normalize("NFD") : s; return d && d !== s ? d : null; }
  function searchItems(ctx, issue) {
    var r = ctx.document.body.search(escapeSearch(issue.search), searchOptions(issue));
    r.load("text");
    return ctx.sync().then(function () {
      var alt = altText(issue.search);
      if (r.items.length || !alt) return r.items;
      var r2 = ctx.document.body.search(escapeSearch(alt), searchOptions(issue));
      r2.load("text");
      return ctx.sync().then(function () { return r2.items; });
    });
  }
  function noSearch() { return P.reject(new Error("Không xác định được vị trí trích dẫn trong văn bản.")); }

  var WordDoc = {
    getText: function (minSel) {
      return Word.run(function (ctx) {
        var sel = ctx.document.getSelection();
        var body = ctx.document.body;
        sel.load("text");
        body.load("text");
        return ctx.sync().then(function () {
          var s = sel.text || "";
          if (s.replace(/\s/g, "").length > (minSel || 1)) return { text: s, scope: "đoạn đang chọn", full: body.text || "" };
          return { text: body.text || "", scope: "toàn bộ văn bản" };
        });
      });
    },
    getParagraphs: function () {
      var nested = supports("WordApi", "1.3");
      return Word.run(function (ctx) {
        var ps = ctx.document.body.paragraphs;
        ps.load(nested ? "text,tableNestingLevel,font/name,font/size" : "text,font/name,font/size");
        return ctx.sync().then(function () {
          return ps.items.map(function (p) {
            return { text: p.text || "", inTable: nested ? p.tableNestingLevel > 0 : false, fontName: p.font.name, fontSize: p.font.size };
          });
        });
      });
    },
    _each: function (issues, apply) {
      issues = issues.filter(function (is) { return is.search && is.search.length <= 250; });
      if (!issues.length) return P.resolve();
      return Word.run(function (ctx) {
        var body = ctx.document.body, found = [];
        issues.forEach(function (is) {
          var r = body.search(escapeSearch(is.search), searchOptions(is));
          r.load("text");
          found.push({ is: is, r: r });
        });
        return ctx.sync().then(function () {
          var again = [];
          found.forEach(function (f) {
            var alt = altText(f.is.search);
            if (!f.r.items.length && alt) {
              var r2 = body.search(escapeSearch(alt), searchOptions(f.is));
              r2.load("text");
              again.push({ is: f.is, r: r2 });
            } else apply(f.is, f.r.items);
          });
          if (!again.length) return ctx.sync();
          return ctx.sync().then(function () {
            again.forEach(function (f) { apply(f.is, f.r.items); });
            return ctx.sync();
          });
        });
      });
    },
    highlight: function (issues) {
      var self = this;
      function paint(list) {
        return self._each(list, function (is, items) {
          if (!isLegal(is)) is.count = items.length || is.count;
          items.forEach(function (it) { it.font.highlightColor = COLORS[is.kind]; });
        });
      }
      var list = issues.filter(needsMark);
      // Nếu Word từ chối cả nhóm (một chỗ tìm không hợp lệ) thì tô từng chỗ, bỏ qua chỗ lỗi
      return paint(list).then(null, function () {
        return sequence(list, function (is) { return paint([is]).then(null, function () { is.noMark = true; }); });
      });
    },
    clearHighlight: function (issues) {
      return this._each(issues.filter(function (is) { return !is.unmarked; }), function (is, items) {
        items.forEach(function (it) { it.font.highlightColor = null; });
      });
    },
    replace: function (issue, replacement) {
      if (!issue.search) return noSearch();
      return Word.run(function (ctx) {
        return searchItems(ctx, issue).then(function (items) {
          var n = 0;
          items.forEach(function (it) {
            if (!sameText(it.text, issue.search, issue.matchCase)) return;
            var text = issue.matchCase ? replacement : VnChecker.applyCase(VnChecker.nfc(it.text), replacement.toLowerCase());
            var nr = it.insertText(text, "Replace");
            nr.font.highlightColor = null;
            n++;
          });
          return ctx.sync().then(function () { return n; });
        });
      });
    },
    select: function (issue) {
      if (!issue.search) return noSearch();
      return Word.run(function (ctx) {
        return searchItems(ctx, issue).then(function (items) {
          if (!items.length) return 0;
          issue.cursor = (issue.cursor || 0) % items.length;
          items[issue.cursor].select();
          issue.cursor++;
          return ctx.sync().then(function () { return items.length; });
        });
      });
    },
    comment: function (issue, text) {
      if (!issue.search) return noSearch();
      return Word.run(function (ctx) {
        return searchItems(ctx, issue).then(function (items) {
          if (!items.length) return 0;
          items[0].insertComment(text);
          return ctx.sync().then(function () { return 1; });
        });
      });
    }
  };

  // Chế độ thử: dùng ô văn bản trên trang thay cho Word
  var DemoDoc = {
    getParagraphs: function () {
      return P.resolve($("demoText").value.split(/\n/).map(function (t) { return { text: t, inTable: false }; }));
    },
    _re: function (issue) {
      var esc = issue.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      var L = VnChecker.LETTER_CLASS;
      var core = issue.wholeWord === false ? "(" + esc + ")" : "(" + esc + ")(?=$|[^" + L + "])";
      var pre = issue.wholeWord === false ? "()" : "(^|[^" + L + "])";
      return new RegExp(pre + core, issue.matchCase ? "g" : "gi");
    },
    getText: function (minSel) {
      var t = $("demoText"), s = t.value.substring(t.selectionStart, t.selectionEnd);
      if (s.replace(/\s/g, "").length > (minSel || 1)) return P.resolve({ text: s, scope: "đoạn đang chọn", full: t.value });
      return P.resolve({ text: t.value, scope: "toàn bộ ô văn bản" });
    },
    highlight: function () { return P.resolve(); },
    clearHighlight: function () { return P.resolve(); },
    replace: function (issue, replacement) {
      if (!issue.search) return noSearch();
      var t = $("demoText"), n = 0;
      t.value = VnChecker.nfc(t.value).replace(this._re(issue), function (m, pre, w) {
        n++;
        return pre + (issue.matchCase ? replacement : VnChecker.applyCase(w, replacement.toLowerCase()));
      });
      return P.resolve(n);
    },
    select: function (issue) {
      if (!issue.search) return noSearch();
      var t = $("demoText"), re = this._re(issue), m, hits = [];
      while ((m = re.exec(t.value)) !== null) { hits.push(m.index + m[1].length); if (!m[0].length) re.lastIndex++; }
      if (!hits.length) return P.resolve(0);
      issue.cursor = (issue.cursor || 0) % hits.length;
      var start = hits[issue.cursor++];
      t.focus();
      t.setSelectionRange(start, start + issue.search.length);
      return P.resolve(hits.length);
    },
    comment: function () { return P.reject(new Error("Ghi chú chỉ dùng được trong Word.")); }
  };

  // Thay nhóm lỗi cũ (cùng loại) bằng nhóm lỗi mới
  function replaceKinds(kinds, fresh) {
    var old = state.issues.filter(function (i) { return kinds.indexOf(i.kind) >= 0 && !i.done; });
    return state.adapter.clearHighlight(old).then(function () {
      state.issues = state.issues.filter(function (i) { return kinds.indexOf(i.kind) < 0 && !i.done; }).concat(fresh);
      return state.adapter.highlight(fresh);
    });
  }

  // ------------------------------------------------------------------
  // Danh sách lỗi
  // ------------------------------------------------------------------
  function sortIssues(list) {
    return list.slice().sort(function (a, b) {
      var la = GROUPS[a.kind] || 0, lb = GROUPS[b.kind] || 0;
      if (la !== lb) return la - lb;
      if (la) {
        var oa = (STATUS[a.status] || STATUS.can_kiem_tra).order, ob = (STATUS[b.status] || STATUS.can_kiem_tra).order;
        if (oa !== ob) return oa - ob;
      }
      return (a.pos || 0) - (b.pos || 0);
    });
  }

  function renderSources(card, sources) {
    if (!sources || !sources.length) return;
    var box = el("div", "sources", "Nguồn: ");
    sources.forEach(function (url, i) {
      var host = url.replace(/^https?:\/\//, "").split("/")[0];
      var a = el("a", "", host);
      a.href = url;
      a.title = url;
      a.onclick = function (e) { e.preventDefault(); openLink(url); };
      if (i) box.appendChild(document.createTextNode(" · "));
      box.appendChild(a);
    });
    card.appendChild(box);
  }

  function render() {
    var list = $("issues");
    list.innerHTML = "";
    var open = sortIssues(openIssues());
    var fixable = open.filter(function (i) { return !isLegal(i); });
    $("toolbar").style.display = open.length ? "flex" : "none";
    $("btnFixAll").style.display = fixable.length ? "" : "none";
    updateMemoryInfo();

    var ov = $("overview");
    if (ov) {
      var showOv = !!state.overview && open.some(function (i) { return i.kind === "ai" || i.kind === "aiwhole"; });
      ov.style.display = showOv ? "block" : "none";
      ov.innerHTML = "";
      if (showOv) { ov.appendChild(el("b", "", "Nhận xét chung của AI: ")); ov.appendChild(document.createTextNode(state.overview)); }
    }

    var lastGroup = 0;
    open.forEach(function (is) {
      var g = GROUPS[is.kind] || 0;
      if (g !== lastGroup && GROUP_TITLES[g]) list.appendChild(el("div", "section", GROUP_TITLES[g]));
      lastGroup = g;
      var st = isLegal(is) ? (STATUS[is.status] || STATUS.can_kiem_tra) : null;
      var card = el("div", "card " + is.kind + (st ? " " + st.cls : ""));
      var head = el("div", "card-head");
      head.appendChild(el("span", "tag", is.tag ? "AI · " + is.tag : TAGS[is.kind]));
      if (st) head.appendChild(el("span", "badge " + st.cls, st.label));
      else if (is.severity && SEVERITY[is.severity]) head.appendChild(el("span", "badge " + SEVERITY[is.severity].cls, SEVERITY[is.severity].label));
      card.appendChild(head);
      card.appendChild(el("div", st ? "cite" : "wrong", is.display));
      if (!st && is.count > 1) card.appendChild(el("span", "count", "× " + is.count + " chỗ"));
      if (is.reason) card.appendChild(el("div", "reason", is.reason));
      if (is.kind === "legalai" && !is.search && is.context) {
        card.appendChild(el("div", "muted", "Trong câu: " + is.context.slice(0, 160)));
      }
      if (is.kind === "aiwhole" && !is.search && is.para) card.appendChild(el("div", "muted", "Ở đoạn thứ " + is.para + " của văn bản."));
      if (is.related) card.appendChild(el("div", "muted", "Đối chiếu với: «" + is.related + "»" + (is.relatedPara ? " (đoạn " + is.relatedPara + ")" : "")));

      var sugg = el("div", "sugg");
      if (is.suggestions.length) {
        if (st) sugg.appendChild(el("span", "muted", "Gợi ý: "));
        is.suggestions.forEach(function (s) {
          var b = button(s, "chip", function () { fixIssue(is, s); });
          b.title = "Bấm để sửa thành: " + s;
          b.disabled = !is.search;
          sugg.appendChild(b);
        });
        card.appendChild(sugg);
      } else if (!st && is.kind !== "aiwhole") {
        sugg.appendChild(el("span", "muted", "Chưa có gợi ý — bấm \"Tìm\" rồi tự sửa trong văn bản."));
        card.appendChild(sugg);
      }
      renderSources(card, is.sources);

      var act = el("div", "actions");
      if (is.search) act.appendChild(button("Tìm", "", function () { selectIssue(is); }));
      if (is.related) act.appendChild(button("Xem chỗ đối chiếu", "", function () {
        selectIssue({ search: is.related, display: is.related, matchCase: true, wholeWord: false, cursor: is.relCursor });
      }));
      if ((st || is.kind === "aiwhole") && is.kind !== "format" && state.canComment && is.search && is.status !== "dung") {
        act.appendChild(button("Ghi chú vào văn bản", "", function () { commentIssue(is); }));
      }
      act.appendChild(button(is.status === "dung" ? "Ẩn" : "Bỏ qua", "", function () { ignoreIssue(is); }));
      if (is.kind === "word") act.appendChild(button("Thêm vào từ điển", "", function () { addToDict(is); }));
      card.appendChild(act);
      list.appendChild(card);
    });
  }

  function makeIssue(kind, fields) {
    fields.id = state.nextId++;
    fields.kind = kind;
    fields.done = false;
    fields.suggestions = fields.suggestions || [];
    return fields;
  }

  function summary(scope) {
    var open = openIssues().filter(function (i) { return !isLegal(i); });
    var mem = openIssues().filter(function (i) { return i.kind === "memory"; }).length;
    var memNote = mem ? " Có " + mem + " chỗ khác với điều bạn đã dạy, xem bên dưới." : "";
    if (!open.length) return setStatus("Không phát hiện lỗi chính tả trong " + scope + "." + (memNote || " 🎉"), mem ? "" : "ok");
    var total = 0;
    open.forEach(function (i) { total += i.count || 1; });
    setStatus("Tìm thấy " + open.length + " lỗi (" + total + " chỗ) trong " + scope + ". Bấm vào ô màu xanh để sửa." + memNote, "");
  }

  // ------------------------------------------------------------------
  // Gọi Claude API
  // ------------------------------------------------------------------
  function apiError(status, data) {
    var msg = data && data.error && data.error.message ? data.error.message : "";
    if (status === 401) return "API key không đúng. Vào Cài đặt để kiểm tra lại.";
    if (/web.?search/i.test(msg)) return "Tài khoản Claude API chưa bật tra cứu web. Vào platform.claude.com → Settings → Privacy, bật Web search rồi thử lại.";
    if (status === 403) return "API key không có quyền dùng mô hình này. " + msg;
    if (status === 404) return "Không tìm thấy mô hình AI. Thử chọn mô hình khác trong Cài đặt. " + msg;
    if (status === 429) return "Gửi quá nhiều yêu cầu hoặc tài khoản hết hạn mức. Thử lại sau ít phút. " + msg;
    if (status === 400 && /credit|balance/i.test(msg)) return "Tài khoản Claude API hết tiền. Bấm \"💳 Nạp tiền\" ở cuối khung để nạp thêm.";
    if (status >= 500) return "Máy chủ Claude đang bận (mã " + status + "). Thử lại sau.";
    return "Lỗi từ Claude API (mã " + status + "): " + msg;
  }

  function postMessages(payload, key, timeoutMs) {
    return new P(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", "https://api.anthropic.com/v1/messages", true);
      xhr.setRequestHeader("content-type", "application/json");
      xhr.setRequestHeader("x-api-key", key);
      xhr.setRequestHeader("anthropic-version", "2023-06-01");
      xhr.setRequestHeader("anthropic-dangerous-direct-browser-access", "true");
      xhr.timeout = timeoutMs || 120000;
      xhr.onload = function () {
        var data = null;
        try { data = JSON.parse(xhr.responseText); } catch (e) { /* không phải JSON */ }
        if (xhr.status >= 200 && xhr.status < 300 && data) resolve(data);
        else reject(new Error(apiError(xhr.status, data)));
      };
      xhr.onerror = function () { reject(new Error("Không kết nối được tới Claude. Kiểm tra mạng Internet.")); };
      xhr.ontimeout = function () { reject(new Error("Claude phản hồi quá lâu. Thử lại với đoạn văn ngắn hơn.")); };
      xhr.send(JSON.stringify(payload));
    });
  }

  // Gọi API kiểu "stream": nhận chữ dần dần để báo tiến độ ngay khi AI đang viết
  function streamMessages(payload, key, timeoutMs, onText) {
    return new P(function (resolve, reject) {
      var xhr = new XMLHttpRequest(), seen = 0, buf = "", text = "", usage = {}, stop = "", failed = null;
      xhr.open("POST", "https://api.anthropic.com/v1/messages", true);
      xhr.setRequestHeader("content-type", "application/json");
      xhr.setRequestHeader("x-api-key", key);
      xhr.setRequestHeader("anthropic-version", "2023-06-01");
      xhr.setRequestHeader("anthropic-dangerous-direct-browser-access", "true");
      xhr.timeout = timeoutMs || 300000;
      function pump() {
        if (xhr.status && (xhr.status < 200 || xhr.status >= 300)) return;
        buf += xhr.responseText.slice(seen);
        seen = xhr.responseText.length;
        var parts = buf.split(/\r?\n\r?\n/);
        buf = parts.pop();
        parts.forEach(function (ev) {
          var data = "";
          ev.split(/\r?\n/).forEach(function (line) { if (line.indexOf("data:") === 0) data += line.slice(5); });
          if (!data) return;
          var o = null;
          try { o = JSON.parse(data); } catch (e) { return; }
          if (o.type === "content_block_delta" && o.delta && o.delta.type === "text_delta") { text += o.delta.text; if (onText) onText(text); }
          else if (o.type === "message_start" && o.message && o.message.usage) usage = o.message.usage;
          else if (o.type === "message_delta") {
            if (o.delta && o.delta.stop_reason) stop = o.delta.stop_reason;
            if (o.usage) for (var k in o.usage) if (o.usage.hasOwnProperty(k)) usage[k] = o.usage[k];
          } else if (o.type === "error") failed = (o.error && o.error.message) || "lỗi không rõ";
        });
      }
      xhr.onprogress = pump;
      xhr.onload = function () {
        if (xhr.status < 200 || xhr.status >= 300) {
          var d = null;
          try { d = JSON.parse(xhr.responseText); } catch (e) { /* không phải JSON */ }
          return reject(new Error(apiError(xhr.status, d)));
        }
        pump();
        buf += "\n\n"; pump();
        addUsage(usage);
        if (failed && !text) return reject(new Error("Claude báo lỗi: " + failed));
        resolve({ text: text, stop: stop });
      };
      xhr.onerror = function () { reject(new Error("Không kết nối được tới Claude. Kiểm tra mạng Internet.")); };
      xhr.ontimeout = function () { reject(new Error("Claude phản hồi quá lâu. Hãy thử lại hoặc bôi đen một phần văn bản để soát.")); };
      payload.stream = true;
      xhr.send(JSON.stringify(payload));
    });
  }

  // Gọi API; nếu Claude tạm dừng giữa chừng (pause_turn) thì gửi tiếp để nó làm xong. Trả về toàn bộ chữ.
  function callClaude(opts) {
    var messages = [{ role: "user", content: opts.user }];
    var text = "", rounds = 0;
    function step() {
      var payload = { model: opts.model, max_tokens: opts.maxTokens || 4096, system: opts.system, messages: messages };
      if (opts.tools) payload.tools = opts.tools;
      return postMessages(payload, opts.key, opts.timeout).then(function (data) {
        addUsage(data.usage);
        (data.content || []).forEach(function (b) { if (b.type === "text") text += b.text; });
        if (data.stop_reason === "pause_turn" && rounds++ < 4) {
          messages = messages.concat([{ role: "assistant", content: data.content }]);
          return step();
        }
        return text;
      });
    }
    return step();
  }

  // Ghi lại lượng dùng AI trong tháng (chỉ lưu trên máy này)
  function monthKey() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1); }
  function loadUsage() {
    var u = null;
    try { u = JSON.parse(store(KEYS.usage) || "null"); } catch (e) { u = null; }
    if (!u || u.month !== monthKey()) u = { month: monthKey(), calls: 0, input: 0, output: 0 };
    return u;
  }
  function addUsage(us) {
    if (!us) return;
    var u = loadUsage();
    u.calls++;
    u.input += (us.input_tokens || 0) + (us.cache_creation_input_tokens || 0) + (us.cache_read_input_tokens || 0);
    u.output += us.output_tokens || 0;
    store(KEYS.usage, JSON.stringify(u));
    updateUsageInfo();
  }
  function fmtTokens(n) { return n < 1000 ? String(n) : n >= 1000000 ? (n / 1000000).toFixed(1).replace(".", ",") + " triệu" : Math.round(n / 1000) + " nghìn"; }
  function updateUsageInfo() {
    var box = $("usageInfo");
    if (!box) return;
    var u = loadUsage(), m = u.month.split("-");
    box.textContent = u.calls
      ? "Tháng " + m[1] + "/" + m[0] + " máy này đã gọi AI " + u.calls + " lần (đọc ~" + fmtTokens(u.input) + ", viết ~" + fmtTokens(u.output) + " token)."
      : "Tháng này máy này chưa dùng AI.";
  }

  // Kiểm tra API key và tài khoản còn tiền không (gửi 1 yêu cầu rất nhỏ, tốn không đáng kể)
  function checkCredit() {
    if (state.busy) return;
    var key = requireKey();
    if (!key) return;
    setBusy(true);
    setStatus("Đang kiểm tra tài khoản AI…");
    postMessages({ model: "claude-haiku-5-5", max_tokens: 1, messages: [{ role: "user", content: "." }] }, key, 30000)
      .then(function (data) {
        addUsage(data.usage);
        setStatus("✓ API key hoạt động và tài khoản còn tiền, dùng AI được. Muốn xem số dư cụ thể hoặc nạp thêm, bấm \"💳 Nạp tiền\".", "ok");
      }, function (e) { setStatus(errText(e), "err"); })
      .then(function () { setBusy(false); });
  }
  function openBilling() {
    openLink(BILLING_URL);
    setStatus("Đã mở trang thanh toán của Claude. Đăng nhập, xem \"Credit balance\" (số dư), bấm \"Buy credits\" để nạp. " +
      "Nên bật \"Auto-reload\" để tự nạp khi gần hết tiền.", "");
  }

  function requireKey() {
    var key = store(KEYS.apiKey);
    if (!key) {
      toggleSettings(true);
      setStatus("Hãy dán API key của Claude vào phần Cài đặt bên dưới rồi bấm Lưu.", "err");
    }
    return key;
  }

  // ------------------------------------------------------------------
  // Kiểm tra nhanh (luật chính tả)
  // ------------------------------------------------------------------
  function runQuick() {
    if (state.busy) return;
    setBusy(true);
    setStatus("Đang kiểm tra…");
    var scope;
    state.adapter.getText()
      .then(function (res) {
        scope = res.scope;
        var found = VnChecker.checkText(res.text, { userDict: loadDict(), skipForeign: skipForeign() });
        return replaceKinds(["memory", "word", "phrase", "dup", "punct"], memoryIssues(res, true).concat(found.map(function (f) {
          return makeIssue(f.kind, {
            display: f.word, search: f.search, reason: f.reason, suggestions: f.suggestions,
            replacement: f.replacement, confident: f.confident, count: f.count, pos: f.pos,
            matchCase: f.matchCase === true, wholeWord: f.wholeWord !== false
          });
        })));
      })
      .then(function () { render(); summary(scope); }, function (e) { setStatus("Có lỗi: " + errText(e), "err"); })
      .then(function () { setBusy(false); });
  }

  // ------------------------------------------------------------------
  // Kiểm tra chính tả bằng AI
  // ------------------------------------------------------------------
  function splitChunks(text) {
    var paras = text.split(/(\r\n|\r|\n)/), chunks = [], cur = "";
    paras.forEach(function (p) {
      if ((cur + p).length > SPELL_CHUNK && cur.replace(/\s/g, "")) { chunks.push(cur); cur = ""; }
      while (p.length > SPELL_CHUNK) {
        var cut = p.lastIndexOf(". ", SPELL_CHUNK);
        if (cut < SPELL_CHUNK / 2) cut = SPELL_CHUNK;
        chunks.push(p.slice(0, cut + 1)); p = p.slice(cut + 1);
      }
      cur += p;
    });
    if (cur.replace(/\s/g, "")) chunks.push(cur);
    return chunks;
  }

  function extractJSON(out, tag) {
    var body = out;
    if (tag) {
      var a = out.lastIndexOf("<" + tag + ">"), b = out.lastIndexOf("</" + tag + ">");
      if (a >= 0 && b > a) body = out.slice(a + tag.length + 2, b);
    }
    var s = body.indexOf("{"), e = body.lastIndexOf("}");
    if (s < 0 || e <= s) return null;
    try { return JSON.parse(body.slice(s, e + 1)); } catch (err) { return null; }
  }

  // Đánh số các đoạn để AI chỉ được vị trí
  function numberParas(text) {
    var paras = [], out = [];
    text.split(/\r\n|\r|\n|\u000b/).forEach(function (t) {
      if (!trim(t)) return;
      paras.push(t);
      out.push("[" + paras.length + "] " + t);
    });
    return { paras: paras, numbered: out.join("\n") };
  }

  // Tính sẵn số ngày giữa các mốc ngày tháng và thứ trong tuần (AI hay tính nhầm)
  var THU = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function fmtDate(d) { return pad2(d.getUTCDate()) + "/" + pad2(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear(); }
  function findDates(t) {
    var out = [], m, re1 = /ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/gi, re2 = /(^|[^\d\/.\-])(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})(?![\d])/g;
    function add(dd, mm, yy, at) {
      dd = +dd; mm = +mm; yy = +yy;
      if (yy < 1900 || yy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31) return;
      var d = new Date(Date.UTC(yy, mm - 1, dd));
      if (d.getUTCDate() !== dd) return;
      out.push({ d: d, at: at });
    }
    while ((m = re1.exec(t)) !== null) add(m[1], m[2], m[3], m.index);
    while ((m = re2.exec(t)) !== null) add(m[2], m[3], m[4], m.index + m[1].length);
    out.sort(function (a, b) { return a.at - b.at; });
    return out;
  }
  function dateFacts(paras) {
    var lines = [], DAY = 86400000;
    paras.forEach(function (p, i) {
      var ds = findDates(p);
      if (!ds.length) return;
      var parts = ds.map(function (x) { return fmtDate(x.d) + " là " + THU[x.d.getUTCDay()]; });
      var line = "[" + (i + 1) + "] " + parts.join("; ");
      for (var k = 0; k + 1 < ds.length; k++) {
        var a = ds[k].d, b = ds[k + 1].d, n = Math.round((b - a) / DAY);
        if (n <= 0) continue;
        line += ". Từ " + fmtDate(a) + " đến " + fmtDate(b) + ": cách " + n + " ngày (" + (n + 1) + " ngày nếu tính cả ngày đầu và ngày cuối)" +
          (n >= 25 ? "; tương đương " + Math.round(n / 30 * 100) / 100 + " tháng nếu 1 tháng = 30 ngày" : "");
      }
      lines.push(line);
    });
    return lines.slice(0, 80).join("\n");
  }

  // Chia văn bản dài thành các phần (theo đoạn) để soát câu chữ từng phần
  function partRanges(paras) {
    var ranges = [], start = 1, len = 0;
    paras.forEach(function (p, i) {
      if (len && len + p.length > REVIEW_PART) { ranges.push([start, i]); start = i + 1; len = 0; }
      len += p.length + 6;
    });
    ranges.push([start, paras.length]);
    return ranges;
  }

  // Tìm lại đoạn AI chép trong văn bản (chấp nhận khác biệt nhỏ về khoảng trắng, ngoặc kép, gạch nối)
  function flexRe(s) {
    var esc = s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\s+/g, "\\s+")
      .replace(/["\u201c\u201d\u201e]/g, "[\"\u201c\u201d\u201e]")
      .replace(/['\u2018\u2019]/g, "['\u2018\u2019]")
      .replace(/[-\u2013\u2014]/g, "[-\u2013\u2014]");
    return new RegExp(esc);
  }
  function locate(s, para, full) {
    if (!s) return null;
    if (para && para.indexOf(s) >= 0) return s;
    if (full.indexOf(s) >= 0) return s;
    var re = flexRe(s), m = (para && re.exec(para)) || re.exec(full);
    if (!m || /[\r\n\u000b\u0007]/.test(m[0])) return null;   // không lấy chỗ vắt qua 2 đoạn
    return m[0];
  }

  // Đọc kết quả; nếu câu trả lời bị cắt giữa chừng thì vẫn cố lấy các lỗi đã viết xong
  function parseReview(out) {
    var obj = extractJSON(out, "ketqua");
    if (obj && (obj.loi || obj.tong_quan)) return obj;
    var at = out.lastIndexOf("\"loi\"");
    if (at < 0) return null;
    var list = [], depth = 0, start = -1, inStr = false, esc = false, i, ch;
    for (i = out.indexOf("[", at) + 1; i > 0 && i < out.length; i++) {
      ch = out.charAt(i);
      if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === "\"") inStr = false; continue; }
      if (ch === "\"") inStr = true;
      else if (ch === "{") { if (!depth) start = i; depth++; }
      else if (ch === "}") {
        depth--;
        if (!depth && start >= 0) { try { list.push(JSON.parse(out.slice(start, i + 1))); } catch (e) { /* bỏ qua */ } start = -1; }
      } else if (ch === "]" && !depth) break;
    }
    var tq = /"tong_quan"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(out), tong = "";
    if (tq) { try { tong = JSON.parse("\"" + tq[1] + "\""); } catch (e) { tong = ""; } }
    return list.length || tong ? { tong_quan: tong, loi: list, partial: true } : null;
  }

  function aiIssue(x, ctx) {
    var type = AI_TYPES[x.loai] ? x.loai : (x.loai ? "khac" : "chinh_ta");
    var whole = AI_TYPES[type][1] === 1;
    var sai = trim(VnChecker.nfc(x.sai || "")), sua = trim(VnChecker.nfc(x.sua || ""));
    var n = parseInt(x.doan, 10) || 0, para = ctx.paras[n - 1] || "";
    var found = locate(sai, para, ctx.text);
    if (found && (found.length > 250 || /[\r\n\u000b\u0007]/.test(found))) found = null;
    if (!found && !whole) return null; // lỗi câu chữ mà không tìm thấy chỗ thì bỏ (tránh AI đoán sai)
    if (!found && !trim(x.giai_thich || "")) return null;
    var sev = SEVERITY[x.muc_do] ? x.muc_do : "nen_sua";
    var rel = null, relPara = 0;
    if (x.lien_quan && x.lien_quan.trich) {
      relPara = parseInt(x.lien_quan.doan, 10) || 0;
      rel = locate(trim(VnChecker.nfc(x.lien_quan.trich)), ctx.paras[relPara - 1] || "", ctx.text);
      if (rel && (rel.length > 250 || rel === found)) rel = null;
    }
    return makeIssue(whole ? "aiwhole" : "ai", {
      display: found || sai || (para ? para.slice(0, 90) + (para.length > 90 ? "…" : "") : "(cả văn bản)"),
      search: found, reason: trim(x.giai_thich || "") || "AI đề xuất sửa",
      suggestions: found && sua && sua !== found ? [sua] : [],
      confident: !whole && sev === "loi", count: 1,
      pos: n * 100000 + (found && para.indexOf(found) > 0 ? para.indexOf(found) : 0),
      matchCase: true,
      wholeWord: !!found && !/\s/.test(found) && isLetter(found.charAt(0)) && isLetter(found.charAt(found.length - 1)),
      tag: AI_TYPES[type][0], severity: sev, para: n,
      related: rel, relatedPara: relPara, context: !found && para ? para : ""
    });
  }

  function reviewSummary(scope, found, failed) {
    var a = 0, b = 0;
    found.forEach(function (i) { if (i.kind === "ai") a++; else b++; });
    var msg = found.length
      ? "AI tìm thấy " + a + " lỗi câu chữ và " + b + " vấn đề tổng thể trong " + scope + ". Bấm gợi ý màu xanh để sửa, bấm \"Tìm\" để xem chỗ đó."
      : "AI không phát hiện lỗi nào trong " + scope + ". 🎉";
    if (failed) msg += " (Có " + failed + " lượt AI trả lời không đọc được, kết quả có thể chưa đủ — hãy thử lại.)";
    setStatus(msg, found.length ? "" : "ok");
  }

  // Chạy nhiều việc cùng lúc (tối đa n việc)
  function pool(items, n, fn) {
    return new P(function (resolve) {
      var next = 0, running = 0, finished = 0;
      if (!items.length) return resolve();
      function launch() {
        while (running < n && next < items.length) {
          (function (idx) {
            running++;
            P.resolve().then(function () { return fn(items[idx], idx); }).then(null, function () {}).then(function () {
              running--; finished++;
              if (finished === items.length) resolve(); else launch();
            });
          })(next++);
        }
      }
      launch();
    });
  }

  function countFound(text) {
    var m = text.match(/"giai_thich"/g);
    return m ? m.length : 0;
  }

  function runAI() {
    if (state.busy) return;
    var key = requireKey();
    if (!key) return;
    var model = store(KEYS.model) || "claude-sonnet-5-5";
    // Lỗi câu chữ dùng mô hình nhanh; lỗi tổng thể dùng mô hình đã chọn
    var fastModel = model === "claude-opus-5-5" ? "claude-sonnet-5-5" : "claude-haiku-5-5";
    setBusy(true);
    setStatus("Đang lấy văn bản…");
    var scope, ctx, found = [], seen = {}, overview = "", failed = 0, done = 0, lastErr = null;
    var prog = { partsDone: 0, parts: 0, whole: "đang đọc", wholeN: 0, t0: new Date().getTime() };
    var queue = P.resolve();

    function showProgress() {
      var now = new Date().getTime(), sec = Math.round((now - prog.t0) / 1000);
      var note = state.note && now - state.note.t < 5000 ? state.note.msg + "\n" : "";
      setStatus(note + "AI đang rà soát (" + sec + " giây)… Câu chữ: xong " + prog.partsDone + "/" + prog.parts + " phần. " +
        "Tổng thể: " + prog.whole + (prog.wholeN ? " — đã thấy " + prog.wholeN + " vấn đề" : "") + ". " +
        "Lỗi tìm được sẽ hiện dần bên dưới.");
    }
    function addResults(obj, main) {
      if (main && obj.tong_quan) { overview = trim(String(obj.tong_quan)); state.overview = overview; }
      var fresh = [];
      (obj.loi || []).forEach(function (x) {
        var is = x && typeof x === "object" ? aiIssue(x, ctx) : null;
        if (!is) return;
        var k = is.kind + "|" + (is.search || is.display) + "|" + is.reason.slice(0, 40);
        var k2 = "s|" + (is.search || "");
        if (seen[k] || (is.search && seen[k2]) || remindedAlready(is)) return;
        seen[k] = true;
        if (is.search) seen[k2] = true;
        found.push(is);
        fresh.push(is);
      });
      if (!fresh.length && !main) return;
      // Đánh dấu vào văn bản lần lượt (không chồng lệnh lên Word)
      queue = queue.then(function () {
        state.issues = state.issues.concat(fresh);
        return state.adapter.highlight(fresh).then(null, function () {});
      }).then(function () { render(); });
    }
    function runJob(job) {
      return streamMessages({ model: job.model, max_tokens: job.maxTokens, system: REVIEW_PROMPT,
        messages: [{ role: "user", content: job.content }] }, key, 300000, function (text) {
        if (job.main) {
          prog.whole = text.indexOf("<ketqua>") >= 0 ? "đang viết kết quả" : "đang lập bảng đối chiếu";
          prog.wholeN = countFound(text);
          showProgress();
        }
      }).then(function (res) {
        var obj = parseReview(res.text);
        if (job.main) prog.whole = "xong"; else prog.partsDone++;
        showProgress();
        if (!obj) { failed++; return; }
        done++;
        if (obj.partial || res.stop === "max_tokens") failed++;
        addResults(obj, job.main);
      }, function (e) {
        failed++; lastErr = e;
        if (job.main) prog.whole = "lỗi"; else prog.partsDone++;
        showProgress();
      });
    }

    state.adapter.getText()
      .then(function (res) {
        scope = res.scope;
        var text = VnChecker.nfc(res.text);
        var np = numberParas(text);
        if (!np.paras.length) throw new Error("Văn bản đang trống.");
        ctx = { text: text, paras: np.paras };
        state.overview = "";
        return replaceKinds(["memory", "ai", "aiwhole"], memoryIssues(res, true)).then(function () {
          render();
          var ranges = partRanges(np.paras), jobs = [];
          // 1 lượt đối chiếu tổng thể trên cả văn bản (mô hình đã chọn)
          var facts = dateFacts(np.paras);
          jobs.push({ main: true, model: model, maxTokens: 12000, content: [
            { type: "text", text: "VĂN BẢN CẦN RÀ SOÁT (" + scope + ", " + np.paras.length + " đoạn):\n<<<\n" + np.numbered + "\n>>>" +
              (facts ? "\n\nBẢNG TÍNH NGÀY (máy tính sẵn, chính xác; dùng để kiểm tra thời hạn và thứ trong tuần):\n" + facts : "") },
            { type: "text", text: "Lượt này CHỈ soát tầng B (lỗi tổng thể, đối chiếu giữa các phần). Lỗi tầng A đang được soát ở lượt khác, không báo lại." +
              taughtBlock("Chỗ nào trong văn bản trái với các điều này thì báo với loai \"da_day\", muc_do \"nen_sua\", và nói rõ điều đã dạy trong giai_thich.") }] });
          // Các lượt soát câu chữ cho từng phần, chạy song song (mô hình nhanh)
          ranges.forEach(function (r, i) {
            var part = np.numbered.split("\n").slice(r[0] - 1, r[1]).join("\n");
            jobs.push({ main: false, model: fastModel, maxTokens: 8000, content: [
              { type: "text", text: "PHẦN " + (i + 1) + "/" + ranges.length + " CỦA VĂN BẢN (đoạn [" + r[0] + "] đến [" + r[1] + "]):\n<<<\n" + part + "\n>>>" },
              { type: "text", text: "Lượt này CHỈ soát tầng A (lỗi trong câu) trong phần trên. Tầng B được soát ở lượt khác. " +
                "Không cần lập bảng kê; để tong_quan là \"\"." + taughtBlock("Cách viết theo các điều này là đúng, không báo lỗi.") }] });
          });
          prog.parts = ranges.length;
          showProgress();
          var timer = setInterval(showProgress, 1000);
          return pool(jobs, REVIEW_PARALLEL, runJob).then(function () { clearInterval(timer); return queue; },
            function (e) { clearInterval(timer); throw e; });
        });
      })
      .then(function () {
        if (!done && lastErr) throw lastErr;
        if (!done) throw new Error("AI trả lời không đúng định dạng. Hãy thử lại.");
        state.overview = overview;
        render();
        var sec = Math.round((new Date().getTime() - prog.t0) / 1000);
        reviewSummary(scope, found, failed);
        $("status").textContent += " (mất " + sec + " giây)";
      }, function (e) { render(); setStatus(errText(e), "err"); })
      .then(function () { setBusy(false); });
  }

  // ------------------------------------------------------------------
  // Kiểm tra thời hạn tố tụng (máy tự tính, không cần AI)
  // ------------------------------------------------------------------
  function runDeadline() {
    if (state.busy) return;
    if (!window.DeadlineChecker) { setStatus("Chưa tải xong bộ kiểm tra thời hạn. Đóng mở lại khung add-in rồi thử lại.", "err"); return; }
    setBusy(true);
    setStatus("Đang tính các thời hạn…");
    var scope, res;
    state.adapter.getText()
      .then(function (r) {
        scope = r.scope;
        res = DeadlineChecker.check(VnChecker.nfc(r.text));
        return replaceKinds(["deadline"], res.issues.map(function (f) {
          return makeIssue("deadline", { status: f.status, display: f.display, search: f.search, reason: f.reason,
            suggestions: f.suggestions, pos: f.pos, matchCase: true, wholeWord: false });
        }));
      })
      .then(function () {
        render();
        if (!res.rows.length) {
          setStatus("Không tìm thấy thời hạn tạm giữ, tạm giam hoặc điều tra nào (có số ngày/tháng hoặc mốc từ ngày… đến ngày…) trong " + scope + ".", "");
          return;
        }
        var bad = res.issues.filter(function (i) { return i.status === "sai"; }).length;
        var warn = res.issues.filter(function (i) { return i.status === "canh_bao"; }).length;
        setStatus("Các thời hạn tìm thấy trong " + scope + (res.category ? " (tội " + res.category + ")" : "") + ":\n• " + res.rows.join("\n• ") +
          "\n\n" + (bad || warn ? bad + " chỗ sai, " + warn + " chỗ cần lưu ý — xem chi tiết bên dưới." : "Các thời hạn khớp với cách tính 01 tháng = 30 ngày. ✓") +
          "\nMáy chỉ tính theo những gì ghi trong văn bản; loại tội và mức tối đa cần bạn đối chiếu hồ sơ.", bad ? "" : (warn ? "" : "ok"));
      }, function (e) { setStatus("Có lỗi: " + errText(e), "err"); })
      .then(function () { setBusy(false); });
  }

  // ------------------------------------------------------------------
  // Tóm tắt và hỏi đáp về văn bản (AI)
  // ------------------------------------------------------------------
  var QA_PROMPT =
    "Bạn là trợ lý đọc hiểu văn bản hành chính, pháp lý tiếng Việt (cơ quan nhà nước, Công an nhân dân). " +
    "Người dùng gửi một văn bản, mỗi đoạn có số thứ tự dạng [12] ở đầu, rồi đặt câu hỏi hoặc yêu cầu tóm tắt.\n" +
    "Quy tắc:\n" +
    "- Chỉ trả lời dựa trên nội dung văn bản; không suy diễn, không bịa. Văn bản không có thông tin thì nói rõ \"Văn bản không đề cập\".\n" +
    "- Sau mỗi ý ghi nguồn dạng [đoạn 12] hoặc [đoạn 3, 5].\n" +
    "- Viết tiếng Việt, ngắn gọn, rõ ràng. Liệt kê bằng dòng bắt đầu \"- \"; ý chính in đậm bằng **...**; " +
    "bảng viết dạng | cột | cột | (dòng đầu là tiêu đề). Không dùng tiêu đề #.\n" +
    "- Nếu câu hỏi cần tính ngày, dùng 01 tháng = 30 ngày cho thời hạn tố tụng hình sự và ghi phép tính.";
  var SUMMARY_ASK =
    "Hãy tóm tắt văn bản theo đúng bố cục sau:\n" +
    "**Thông tin chung:** loại văn bản, cơ quan ban hành, số ký hiệu, ngày ban hành, trích yếu (1–2 dòng).\n" +
    "**Nội dung chính:** 3–7 dòng gạch đầu dòng.\n" +
    "**Bảng nhiệm vụ:** bảng | Đơn vị / người thực hiện | Nhiệm vụ | Thời hạn | Nguồn | (bỏ phần này nếu văn bản không giao nhiệm vụ).\n" +
    "**Các mốc thời gian cần nhớ:** gạch đầu dòng, ghi rõ ngày (bỏ phần này nếu không có).";

  function escHtml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function inlineMd(s) {
    return escHtml(s)
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/\[(?:đoạn|Đoạn)\s*([\d,\s–\-và]+)\]/g, function (m, nums) {
        return nums.split(/[,\s–\-]+|và/).filter(function (x) { return /^\d+$/.test(x); }).map(function (n) {
          return "<a href=\"#\" class=\"para-ref\" data-p=\"" + n + "\">đoạn " + n + "</a>";
        }).join(", ").replace(/^/, "[") + "]";
      });
  }
  // Hiển thị câu trả lời: đoạn văn, gạch đầu dòng, chữ đậm, bảng
  function renderMd(text) {
    var lines = String(text).replace(/\r/g, "").split("\n"), html = [], i = 0;
    while (i < lines.length) {
      var l = lines[i];
      if (/^\s*\|/.test(l)) {
        var rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(lines[i]); i++; }
        var t = "<table>";
        rows.forEach(function (r, idx) {
          if (/^[\s|:\-]+$/.test(r)) return;   // dòng kẻ |---|---|
          var cells = r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|");
          var tag = idx === 0 ? "th" : "td";
          t += "<tr>" + cells.map(function (c) { return "<" + tag + ">" + inlineMd(c.trim()) + "</" + tag + ">"; }).join("") + "</tr>";
        });
        html.push(t + "</table>");
        continue;
      }
      if (/^\s*[-•*]\s+/.test(l)) {
        var items = [];
        while (i < lines.length && /^\s*[-•*]\s+/.test(lines[i])) { items.push("<li>" + inlineMd(lines[i].replace(/^\s*[-•*]\s+/, "")) + "</li>"); i++; }
        html.push("<ul>" + items.join("") + "</ul>");
        continue;
      }
      if (l.trim()) html.push("<p>" + inlineMd(l.replace(/^#+\s*/, "")) + "</p>");
      i++;
    }
    return html.join("");
  }

  function paraSnippet(p) {
    var s = String(p || "").split("\t")[0].replace(/^\s+/, "");
    if (s.length > 60) { s = s.slice(0, 60); var cut = s.lastIndexOf(" "); if (cut > 20) s = s.slice(0, cut); }
    return s.replace(/\s+$/, "");
  }

  function showQa(title, html, plain) {
    var box = $("qa");
    box.style.display = "block";
    $("qaTitle").textContent = title;
    $("qaBody").innerHTML = html;
    state.qaPlain = plain || "";
    var links = $("qaBody").querySelectorAll("a.para-ref");
    for (var i = 0; i < links.length; i++) {
      links[i].onclick = function (e) {
        e.preventDefault();
        var n = parseInt(this.getAttribute("data-p"), 10), p = state.qa && state.qa.paras[n - 1];
        if (!p) return;
        var snip = paraSnippet(p);
        if (snip) selectIssue({ search: snip, display: snip, matchCase: true, wholeWord: false });
      };
    }
  }

  function runQa(question, isSummary) {
    if (state.busy) return;
    var key = requireKey();
    if (!key) return;
    question = trim(question);
    if (!question) { setStatus("Hãy gõ câu hỏi vào ô bên trên rồi bấm nút ➤ (hoặc Enter).", "err"); return; }
    var model = store(KEYS.model) || "claude-sonnet-5-5";
    setBusy(true);
    var t0 = new Date().getTime(), title = isSummary ? "📝 Tóm tắt văn bản" : "💬 " + question;
    state.adapter.getText(isSummary ? 300 : 100000000)
      .then(function (res) {
        var text = VnChecker.nfc(res.text), np = numberParas(text);
        if (!np.paras.length) throw new Error("Văn bản đang trống.");
        // Văn bản khác lần trước thì bắt đầu cuộc hỏi đáp mới
        if (!state.qa || state.qa.text !== text) state.qa = { text: text, paras: np.paras, history: [], numbered: np.numbered, scope: res.scope };
        var qa = state.qa;
        var messages = [];
        var docBlock = { type: "text", cache_control: { type: "ephemeral" },
          text: "VĂN BẢN (" + qa.scope + ", " + qa.paras.length + " đoạn):\n<<<\n" + qa.numbered + "\n>>>" };
        qa.history.slice(-4).forEach(function (h, i) {
          messages.push({ role: "user", content: i === 0 ? [docBlock, { type: "text", text: h.q }] : h.q });
          messages.push({ role: "assistant", content: h.a });
        });
        var ask = isSummary ? SUMMARY_ASK : question;
        messages.push({ role: "user", content: messages.length ? ask : [docBlock, { type: "text", text: ask }] });
        showQa(title, "<p class=\"muted\">AI đang đọc văn bản…</p>");
        setStatus("");
        var last = 0;
        return streamMessages({ model: model, max_tokens: 4000, system: QA_PROMPT + taughtBlock("Dùng để hiểu đúng người, đơn vị; câu trả lời vẫn phải dựa trên văn bản."), messages: messages }, key, 180000, function (txt) {
          var now = new Date().getTime();
          if (now - last < 150) return;
          last = now;
          showQa(title, renderMd(txt), txt);
        }).then(function (r) {
          showQa(title, renderMd(r.text) + "<p class=\"muted\">Mất " + Math.round((new Date().getTime() - t0) / 1000) +
            " giây. Bấm [đoạn …] để xem chỗ đó trong văn bản. Kết quả AI chỉ để tham khảo.</p>", r.text);
          qa.history.push({ q: ask, a: r.text || "(không có trả lời)" });
          if (!isSummary) $("qaInput").value = "";
        });
      })
      .then(null, function (e) { showQa(title, "<p class=\"err-text\">" + escHtml(errText(e)) + "</p>"); })
      .then(function () { setBusy(false); });
  }

  function copyQa() {
    var t = state.qaPlain || "";
    if (!t) return;
    var ta = document.createElement("textarea");
    ta.value = t.replace(/\*\*/g, "");
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    setStatus(ok ? "Đã sao chép câu trả lời. Dán (Ctrl + V) vào chỗ cần dùng." : "Không sao chép được tự động. Hãy bôi đen câu trả lời rồi bấm Ctrl + C.", ok ? "ok" : "err");
  }

  // ------------------------------------------------------------------
  // Rà soát căn cứ pháp lý
  // ------------------------------------------------------------------
  function batchSentences(sentences) {
    var batches = [], cur = [], len = 0;
    sentences.forEach(function (s) {
      if (cur.length && (cur.length >= 4 || len + s.length > 1800)) { batches.push(cur); cur = []; len = 0; }
      cur.push(s); len += s.length;
    });
    if (cur.length) batches.push(cur);
    return batches;
  }

  function legalSummary(scope, aiDone, aiNote) {
    var list = openIssues().filter(function (i) { return i.kind === "legal" || i.kind === "legalai"; }), count = {};
    list.forEach(function (i) { count[i.status] = (count[i.status] || 0) + 1; });
    var parts = [];
    Object.keys(STATUS).forEach(function (k) { if (count[k]) parts.push(count[k] + " " + STATUS[k].label.replace(/^\S+\s/, "").toLowerCase()); });
    var msg = list.length ? "Kết quả rà soát " + scope + ": " + parts.join(", ") + "." : "Không phát hiện vấn đề về hình thức trích dẫn trong " + scope + ".";
    if (aiNote) msg += " " + aiNote;
    setStatus(msg, aiDone && !count.sai && !count.het_hieu_luc ? "ok" : "");
  }

  function runLegal() {
    if (state.busy) return;
    setBusy(true);
    setStatus("Đang kiểm tra hình thức trích dẫn…");
    var key = store(KEYS.apiKey);
    var model = store(KEYS.legalModel) || "claude-sonnet-5-5";
    var scope, sentences = [];

    state.adapter.getText()
      .then(function (res) {
        scope = res.scope;
        var local = LegalChecker.check(res.text).map(function (f) {
          return makeIssue("legal", { status: f.status, display: f.display, search: f.search, pos: f.pos,
            reason: f.reason, suggestions: f.suggestions, matchCase: true, wholeWord: false });
        });
        sentences = LegalChecker.citationSentences(res.text, LEGAL_MAX_SENTENCES);
        return replaceKinds(["legal", "legalai"], local);
      })
      .then(function () {
        render();
        if (!key) {
          legalSummary(scope, false, "Muốn AI tra cứu nội dung điều luật và hiệu lực văn bản, hãy nhập API key trong Cài đặt.");
          return;
        }
        if (!sentences.length) { legalSummary(scope, true, "Không thấy câu nào có trích dẫn văn bản để AI tra cứu."); return; }
        var batches = batchSentences(sentences);
        var failed = 0;
        return sequence(batches, function (batch, bi) {
          setStatus("AI đang tra cứu nhóm " + (bi + 1) + "/" + batches.length + " (" + sentences.length +
            " câu có trích dẫn). Mỗi nhóm có thể mất 1–2 phút…");
          var user = "Các câu cần rà soát:\n" + batch.map(function (s, i) { return "[" + (i + 1) + "] " + s; }).join("\n");
          return callClaude({ key: key, model: model, system: legalPrompt(), user: user, maxTokens: 8000, timeout: 300000,
            tools: [{ type: "web_search_20250305", name: "web_search", max_uses: Math.min(12, batch.length * 3) }] })
            .then(function (out) {
              var obj = extractJSON(out, "ketqua");
              if (!obj) { failed++; return; }
              var fresh = [];
              (obj.ket_qua || []).forEach(function (x) {
                if (!x) return;
                var sentence = batch[(parseInt(x.cau, 10) || 1) - 1] || "";
                var cite = trim(VnChecker.nfc(x.trich_dan));
                if (!cite) return;
                var status = STATUS[x.danh_gia] ? x.danh_gia : "can_kiem_tra";
                var goiY = trim(VnChecker.nfc(x.goi_y));
                var inText = sentence.indexOf(cite) >= 0 && cite.length <= 250;
                fresh.push(makeIssue("legalai", {
                  status: status, display: cite, search: inText ? cite : null, context: sentence,
                  reason: trim(x.nhan_xet), suggestions: goiY && goiY !== cite && status !== "dung" ? [goiY] : [],
                  sources: (x.nguon || []).filter(function (u) { return /^https?:\/\//.test(u); }).slice(0, 3),
                  matchCase: true, wholeWord: false, pos: 100000 + bi * 10 + (parseInt(x.cau, 10) || 0)
                }));
              });
              // Mục kiểm tra hình thức trùng với kết quả AI (cùng báo có vấn đề) thì ẩn bớt cho gọn
              fresh.forEach(function (f) {
                if (f.status === "dung" || f.status === "can_kiem_tra") return;
                state.issues.forEach(function (l) {
                  if (l.kind === "legal" && !l.done && (f.display.indexOf(l.display) >= 0 || l.display.indexOf(f.display) >= 0)) l.done = true;
                });
              });
              state.issues = state.issues.concat(fresh);
              return state.adapter.highlight(fresh).then(render);
            }, function (e) {
              if (/API key|hết tiền|chưa bật|kết nối/.test(errText(e))) throw e;
              failed++;
            });
        }).then(function () {
          var note = failed ? "Có " + failed + " nhóm AI không trả kết quả, hãy thử lại." : "";
          if (sentences.length >= LEGAL_MAX_SENTENCES) note += " Chỉ rà soát " + LEGAL_MAX_SENTENCES + " câu đầu; bôi đen từng phần để rà soát tiếp.";
          legalSummary(scope, true, note + " Kết quả AI chỉ để tham khảo — hãy mở nguồn để đối chiếu.");
        });
      })
      .then(null, function (e) { render(); setStatus(errText(e), "err"); })
      .then(function () { setBusy(false); });
  }

  // ------------------------------------------------------------------
  // Thể thức văn bản
  // ------------------------------------------------------------------
  var BODY_ROLES = { body: 1, cancu: 1, dieu: 1 };

  function fontIssues(paras, roles, st) {
    var out = [], wrongFont = 0, wrongSize = 0, i;
    for (i = 0; i < paras.length; i++) {
      var p = paras[i];
      if (!trim(p.text) || p.fontName === undefined) continue;
      if (p.fontName !== st.font) wrongFont++;
      if (BODY_ROLES[roles[i]] && !p.inTable && (p.fontSize === null || p.fontSize < 13 || p.fontSize > 14)) wrongSize++;
    }
    if (wrongFont) out.push({ kind: "format", status: "sai", display: wrongFont + " đoạn không dùng phông " + st.font, search: null, pos: -2,
      reason: "Văn bản hành chính dùng phông " + st.font + " (bộ mã Unicode), màu đen. Bấm \"Tự chỉnh thể thức\" để sửa.", suggestions: [] });
    if (wrongSize) out.push({ kind: "format", status: "sai", display: wrongSize + " đoạn nội dung có cỡ chữ ngoài 13–14", search: null, pos: -1,
      reason: "Nội dung văn bản dùng cỡ chữ 13 hoặc 14. Bấm \"Tự chỉnh thể thức\" để sửa.", suggestions: [] });
    return out;
  }

  function marginIssues() {
    if (!state.inWord || !supports("WordApiDesktop", "1.3")) return P.resolve([]);
    return Word.run(function (ctx) {
      var secs = ctx.document.sections;
      secs.load("items");
      return ctx.sync().then(function () {
        if (!secs.items.length) return [];
        var ps = secs.items[0].pageSetup;
        ps.load("topMargin,bottomMargin,leftMargin,rightMargin");
        return ctx.sync().then(function () {
          var bad = [];
          function mm(v) { return Math.round(v / MM); }
          if (mm(ps.topMargin) < 20 || mm(ps.topMargin) > 25) bad.push("trên " + mm(ps.topMargin) + " mm (chuẩn 20–25)");
          if (mm(ps.bottomMargin) < 20 || mm(ps.bottomMargin) > 25) bad.push("dưới " + mm(ps.bottomMargin) + " mm (chuẩn 20–25)");
          if (mm(ps.leftMargin) < 30 || mm(ps.leftMargin) > 35) bad.push("trái " + mm(ps.leftMargin) + " mm (chuẩn 30–35)");
          if (mm(ps.rightMargin) < 15 || mm(ps.rightMargin) > 20) bad.push("phải " + mm(ps.rightMargin) + " mm (chuẩn 15–20)");
          return bad.length ? [{ kind: "format", status: "sai", display: "Lề trang chưa đúng", search: null, pos: -3,
            reason: "Lề " + bad.join("; ") + ". Bấm \"Tự chỉnh thể thức\" để sửa.", suggestions: [] }] : [];
        });
      });
    }).then(null, function () { return []; });
  }

  function runFormatCheck(silentScope) {
    if (state.busy && !silentScope) return P.resolve();
    setBusy(true);
    setStatus("Đang kiểm tra thể thức…");
    var st = fmtSettings(), found = [];
    return state.adapter.getParagraphs()
      .then(function (paras) {
        var roles = FormatChecker.classify(paras);
        found = FormatChecker.check(paras, roles).concat(fontIssues(paras, roles, st));
        return marginIssues();
      })
      .then(function (m) {
        found = found.concat(m).map(function (f) {
          return makeIssue("format", { status: f.status, display: f.display, search: f.search, pos: f.pos, reason: f.reason,
            suggestions: f.suggestions, matchCase: true, wholeWord: false });
        });
        return replaceKinds(["format"], found);
      })
      .then(function () {
        render();
        var n = found.length;
        if (silentScope) setStatus(silentScope + (n ? " Còn " + n + " điểm cần xem lại bên dưới (chủ yếu về chữ, cần bạn xác nhận)." : " Không còn lỗi thể thức nào phát hiện được."), n ? "" : "ok");
        else setStatus(n ? "Phát hiện " + n + " điểm về thể thức. Lỗi về chữ: bấm ô xanh để sửa; lỗi về định dạng: bấm \"Tự chỉnh thể thức\"." :
          "Không phát hiện lỗi thể thức. 🎉", n ? "" : "ok");
      }, function (e) { setStatus("Có lỗi: " + errText(e), "err"); })
      .then(function () { setBusy(false); });
  }

  function pageNumberOoxml(size) {
    return '<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">' +
      '<pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml"><pkg:xmlData>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" ' +
      'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' +
      '</pkg:xmlData></pkg:part><pkg:part pkg:name="/word/document.xml" ' +
      'pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"><pkg:xmlData>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:jc w:val="center"/></w:pPr>' +
      '<w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>' +
      '<w:sz w:val="' + (size * 2) + '"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:body></w:document></pkg:xmlData></pkg:part></pkg:package>';
  }

  function runFormatApply() {
    if (state.busy) return;
    if (!state.inWord) { setStatus("Tự chỉnh thể thức chỉ chạy được trong Word. Ở chế độ thử, hãy dùng \"Kiểm tra thể thức\".", "err"); return; }
    setBusy(true);
    setStatus("Đang chỉnh thể thức…");
    var st = fmtSettings(), notes = [], counts = 0;
    var nested = supports("WordApi", "1.3");

    Word.run(function (ctx) {
      var ps = ctx.document.body.paragraphs;
      ps.load(nested ? "text,tableNestingLevel" : "text");
      return ctx.sync().then(function () {
        var paras = ps.items.map(function (p) { return { text: p.text || "", inTable: nested ? p.tableNestingLevel > 0 : false }; });
        var roles = FormatChecker.classify(paras);
        ps.items.forEach(function (p, i) {
          var role = roles[i], inTable = paras[i].inTable;
          p.font.name = st.font;
          p.font.color = "#000000";
          if (inTable && (role === "body" || role === "empty")) return;   // bảng số liệu: chỉ đổi phông
          var f = FormatChecker.formatFor(role, inTable, st);
          if (f.size) p.font.size = f.size;
          if (f.bold !== undefined) p.font.bold = f.bold;
          if (f.italic !== undefined) p.font.italic = f.italic;
          if (role === "empty") return;
          if (f.align) p.alignment = f.align;
          if (f.indent !== undefined) p.firstLineIndent = f.indent * CM;
          if (f.left !== undefined) p.leftIndent = f.left;
          if (f.after !== undefined) p.spaceAfter = f.after;
          p.spaceBefore = f.before || 0;
          if (f.line) p.lineSpacing = f.line * 12;
          counts++;
        });
        return ctx.sync();
      }).then(function () {
        // Lề trang (Word Microsoft 365 trên máy tính)
        if (!supports("WordApiDesktop", "1.3")) {
          notes.push("Word này chưa cho add-in chỉnh lề: vào Layout → Margins → Custom Margins, đặt Trên " + st.margins.top + ", Dưới " + st.margins.bottom +
            ", Trái " + st.margins.left + ", Phải " + st.margins.right + " mm.");
          return;
        }
        var secs = ctx.document.sections;
        secs.load("items");
        return ctx.sync().then(function () {
          secs.items.forEach(function (sec) {
            sec.pageSetup.topMargin = st.margins.top * MM;
            sec.pageSetup.bottomMargin = st.margins.bottom * MM;
            sec.pageSetup.leftMargin = st.margins.left * MM;
            sec.pageSetup.rightMargin = st.margins.right * MM;
          });
          return ctx.sync();
        }).then(null, function () { notes.push("Không chỉnh được lề trang tự động, hãy chỉnh tay trong Layout → Margins."); });
      }).then(function () {
        if (!st.pageNumbers) return;
        var secs = ctx.document.sections;
        secs.load("items");
        return ctx.sync().then(function () {
          var header = secs.items[0].getHeader("Primary");
          header.load("text");
          return ctx.sync().then(function () {
            if (trim(header.text)) { notes.push("Đầu trang đã có nội dung nên không chèn số trang."); return; }
            header.insertOoxml(pageNumberOoxml(st.bodySize), "Start");
            notes.push("Đã chèn số trang ở giữa lề trên. Để ẩn số ở trang đầu: bấm đúp vào đầu trang → tick \"Different First Page\".");
            return ctx.sync();
          });
        }).then(null, function () { notes.push("Không chèn được số trang tự động."); });
      });
    })
      .then(function () {
        setBusy(false);
        return runFormatCheck("Đã chỉnh định dạng " + counts + " đoạn (Ctrl + Z để hoàn tác). " + notes.join(" "));
      }, function (e) { setBusy(false); setStatus("Không chỉnh được: " + errText(e), "err"); });
  }

  function saveFormatSettings() {
    var st = fmtSettings();
    st.bodySize = parseInt($("fBody").value, 10) || 14;
    st.lineSpacing = parseFloat($("fLine").value) || 1.15;
    st.firstIndent = parseFloat($("fIndent").value) || 1.27;
    st.margins = {
      top: parseFloat($("fTop").value) || 20, bottom: parseFloat($("fBottom").value) || 20,
      left: parseFloat($("fLeft").value) || 30, right: parseFloat($("fRight").value) || 15
    };
    st.pageNumbers = $("fPage").checked;
    store(KEYS.format, JSON.stringify(st));
  }
  function loadFormatSettings() {
    var st = fmtSettings();
    $("fBody").value = String(st.bodySize);
    $("fLine").value = String(st.lineSpacing);
    $("fIndent").value = String(st.firstIndent);
    $("fTop").value = st.margins.top; $("fBottom").value = st.margins.bottom;
    $("fLeft").value = st.margins.left; $("fRight").value = st.margins.right;
    $("fPage").checked = !!st.pageNumbers;
  }

  // ------------------------------------------------------------------
  // Các thao tác trên từng mục
  // ------------------------------------------------------------------
  // Sửa được cả khi AI vẫn đang rà soát phần còn lại
  function beginFix() {
    if (state.fixing) return false;
    state.fixing = true;
    state.fixOwnBusy = !state.busy;
    if (state.fixOwnBusy) setBusy(true);
    return true;
  }
  function endFix() {
    state.fixing = false;
    if (state.fixOwnBusy) setBusy(false);
  }
  function tell(msg, kind) {
    state.note = { msg: msg, t: new Date().getTime() };
    setStatus(msg, kind);
  }

  function fixIssue(is, replacement) {
    if (!beginFix()) return;
    state.adapter.replace(is, replacement)
      .then(function (n) {
        if (n) {
          is.done = true;
          render();
          tell("Đã sửa " + n + " chỗ: \"" + is.display + "\" → \"" + replacement + "\".", "ok");
        } else {
          tell("Không tìm thấy \"" + is.display + "\" trong văn bản — có thể chỗ này đã được sửa tay. Bấm \"Tìm\" để kiểm tra hoặc \"Bỏ qua\".", "err");
        }
      }, function (e) { tell("Không sửa được: " + errText(e), "err"); })
      .then(endFix, endFix);
  }

  function fixAll() {
    var targets = openIssues().filter(function (i) { return !isLegal(i) && i.confident && i.suggestions.length; });
    if (!targets.length) { tell("Không có lỗi nào chắc chắn để sửa tự động. Hãy chọn gợi ý cho từng lỗi.", ""); return; }
    if (!beginFix()) return;
    var total = 0;
    sequence(targets, function (is) {
      var rep = is.kind === "word" ? is.suggestions[0].toLowerCase() : (is.replacement || is.suggestions[0]);
      return state.adapter.replace(is, rep).then(function (n) { total += n; if (n) is.done = true; });
    }).then(function () {
      render();
      tell("Đã sửa " + total + " chỗ. Các lỗi còn lại cần bạn tự chọn cách sửa.", "ok");
    }, function (e) { render(); tell("Có lỗi khi sửa: " + errText(e), "err"); })
      .then(endFix, endFix);
  }

  function selectIssue(is) {
    state.adapter.select(is).then(function (n) {
      if (!n) setStatus("Không còn thấy \"" + is.display + "\" trong văn bản.", "");
    }, function (e) { setStatus(errText(e), "err"); });
  }

  function commentIssue(is) {
    var st = STATUS[is.status] || STATUS.can_kiem_tra;
    var text = is.kind === "aiwhole"
      ? "[AI rà soát – " + is.tag + "] " + (is.reason || "") + (is.related ? " Đối chiếu: «" + is.related + "»." : "")
      : "[" + (is.kind === "deadline" ? "Thời hạn tố tụng" : is.kind === "memory" ? "Đối chiếu điều đã dạy" : "Rà soát căn cứ") + " – " + st.label + "] " + (is.reason || "");
    if (is.suggestions.length) text += " Gợi ý: " + is.suggestions[0] + ".";
    if (is.sources && is.sources.length) text += " Nguồn: " + is.sources.join(" ; ");
    state.adapter.comment(is, text).then(function (n) {
      setStatus(n ? "Đã thêm ghi chú vào văn bản." : "Không tìm thấy đoạn trích dẫn trong văn bản.", n ? "ok" : "");
    }, function (e) { setStatus(errText(e), "err"); });
  }

  function ignoreIssue(is) {
    is.done = true;
    if (is.kind === "memory") { state.memIgnored[memoryKey(is)] = true; updateMemoryInfo(); }
    render();
    state.adapter.clearHighlight([is]).then(null, function () {});
  }

  function addToDict(is) {
    var d = loadDict();
    d[is.search.toLowerCase()] = true;
    saveDict(d);
    ignoreIssue(is);
    updateDictInfo();
    setStatus("Đã thêm \"" + is.display + "\" vào từ điển riêng. Lần sau sẽ không báo lỗi từ này.", "ok");
  }

  function clearHighlights() {
    if (state.busy) return;
    setBusy(true);
    state.adapter.clearHighlight(state.issues)
      .then(function () {
        openIssues().forEach(function (i) { if (i.kind === "memory") state.memIgnored[memoryKey(i)] = true; });
        state.issues = []; state.overview = ""; render(); setStatus("Đã xóa tô màu và danh sách.", "ok"); },
        function (e) { setStatus(errText(e), "err"); })
      .then(function () { setBusy(false); });
  }

  // ------------------------------------------------------------------
  // Dạy AI ghi nhớ: lưu trên kho GitHub riêng tư (máy giữ một bản để dùng khi mất mạng), tự nhắc khi văn bản viết khác
  // ------------------------------------------------------------------
  function loadMemory() {
    var list = null;
    try { list = JSON.parse(store(KEYS.memory) || "[]"); } catch (e) { list = null; }
    return Array.isArray(list) ? list.filter(function (x) { return typeof x === "string" && x; }) : [];
  }
  function saveMemory(list) {
    var json = JSON.stringify(list);
    store(KEYS.memory, json);
    return store(KEYS.memory) === json;   // false khi máy chặn hoặc hết chỗ lưu
  }
  // Các thay đổi chưa đưa lên GitHub
  function loadOps() {
    var list = null;
    try { list = JSON.parse(store(KEYS.memoryOps) || "[]"); } catch (e) { list = null; }
    return Array.isArray(list) ? list : [];
  }
  function saveOps(ops) { store(KEYS.memoryOps, ops.length ? JSON.stringify(ops) : null); }
  function connected() { return !!(store(KEYS.ghRepo) && store(KEYS.ghToken)); }
  function githubRequest(method, url, token, body) {
    return new P(function (resolve) {
      var xhr = new XMLHttpRequest();
      xhr.open(method, url, true);
      xhr.setRequestHeader("Accept", "application/vnd.github+json");
      xhr.setRequestHeader("Authorization", "Bearer " + token);
      if (body) xhr.setRequestHeader("Content-Type", "application/json");
      xhr.timeout = 20000;
      xhr.onload = function () {
        var d = null;
        try { d = JSON.parse(xhr.responseText); } catch (e) { /* không phải JSON */ }
        resolve({ status: xhr.status, data: d || {} });
      };
      xhr.onerror = xhr.ontimeout = function () { resolve({ status: 0, data: {} }); };
      xhr.send(body ? JSON.stringify(body) : null);
    });
  }
  // Đưa thay đổi lên GitHub và lấy bản mới nhất về. Trả về "" nếu xong, hoặc câu báo lỗi.
  function syncMemory() {
    if (!connected() || !window.GithubMemory) return P.resolve("");
    if (state.syncing) { state.syncAgain = true; return state.syncing; }
    var ops = loadOps(), repo = store(KEYS.ghRepo), token = store(KEYS.ghToken);
    state.cloud = "Đang lưu lên GitHub…";
    updateMemoryInfo();
    state.syncing = GithubMemory.sync({ repo: repo, token: token, ops: ops, cached: loadMemory(), add: MemoryChecker.add, request: githubRequest })
      .then(function (res) {
        if (repo !== store(KEYS.ghRepo) || token !== store(KEYS.ghToken)) return "";   // vừa đổi kho trong lúc chờ
        // Mã chỉ xem: điều tự dạy vẫn giữ trên máy này, chồng lên danh sách nhận về
        var added = loadOps().slice(ops.length), rest = res.readOnly ? ops.concat(added) : added;
        saveOps(rest);
        saveMemory(GithubMemory.applyOps(res.notes, added, MemoryChecker.add));
        state.cloud = res.readOnly ? "✓ Đã nhận từ GitHub (chỉ xem)" : "✓ Đã khớp với GitHub";
        state.readOnly = res.readOnly;
        return "";
      }).then(null, function (e) { state.cloud = "⚠ Chưa lưu được lên GitHub"; return errText(e); })
      .then(function (err) {
        state.syncing = null;
        renderMemory();
        remind();
        if (state.syncAgain) { state.syncAgain = false; if (!err) return syncMemory(); }
        return err;
      });
    return state.syncing;
  }
  function changeMemory(notes, op) {
    if (!saveMemory(notes)) return false;
    if (connected()) saveOps(loadOps().concat([op]));
    return true;
  }
  function pushMemory(doneMsg) {
    if (!connected()) { setStatus(doneMsg + "\nMới lưu tạm trên máy này. Bấm \"Lưu lên GitHub\" để kết nối kho của bạn.", "ok"); return; }
    setStatus(doneMsg, "ok");
    syncMemory().then(function (err) { if (!err && state.readOnly) setStatus(doneMsg + "\nMã của bạn chỉ được xem, nên thay đổi này chỉ có trên máy này.", "ok");
      if (err) setStatus(doneMsg + "\nChưa đưa được lên GitHub, sẽ thử lại lần sau. " + err, "err"); });
  }
  function saveGithubSettings() {
    var repo = GithubMemory.cleanRepo($("ghRepo").value), token = $("ghToken").value.replace(/\s/g, "");
    if (!token) { store(KEYS.ghToken, null); saveOps([]); state.cloud = ""; updateMemoryInfo(); return P.resolve(""); }
    if (!repo) return P.resolve("Tên kho GitHub phải có dạng ten-tai-khoan/ten-kho.");
    if (repo !== store(KEYS.ghRepo) || !store(KEYS.ghToken)) saveOps(loadMemory().map(function (t) { return { op: "new", text: t }; }));
    store(KEYS.ghRepo, repo);
    store(KEYS.ghToken, token);
    return syncMemory();
  }
  function defaultRepo() {
    var m = /^([^.]+)\.github\.io$/.exec(location.hostname);
    return store(KEYS.ghRepo) || (m ? m[1] + "/ra-soat-ghi-nho" : "");
  }
  function openGithubSetup() {
    toggleSettings(true);
    $("ghBox").scrollIntoView();
  }

  function memoryKey(is) { return is.display + "|" + is.reason; }
  // fresh = true khi người dùng tự bấm kiểm tra: xét lại cả những chỗ đã bỏ qua
  function memoryIssues(res, fresh) {
    var notes = loadMemory();
    if (fresh) state.memIgnored = {};
    if (!notes.length || !window.MemoryChecker) return [];
    return MemoryChecker.check(res.text, notes, { full: res.full }).map(function (f) {
      return makeIssue("memory", { status: f.status, display: f.display, search: f.search, reason: f.reason, suggestions: f.suggestions,
        pos: f.pos, count: f.count, matchCase: true, wholeWord: false });
    }).filter(function (is) { return !state.memIgnored[memoryKey(is)]; });
  }
  // AI báo trùng chỗ máy đã nhắc thì bỏ
  function remindedAlready(is) {
    return !!is.search && state.issues.some(function (m) {
      return m.kind === "memory" && !m.done && (m.display.indexOf(is.search) >= 0 || is.search.indexOf(m.display) >= 0);
    });
  }
  function taughtBlock(rule) {
    var notes = loadMemory();
    if (!notes.length) return "";
    return "\n\nĐIỀU NGƯỜI DÙNG ĐÃ DẠY (thông tin đúng do người dùng cung cấp):\n- " + notes.join("\n- ") + "\n" + rule;
  }

  // Tự nhắc: soát ngầm khi mở khung và khi người dùng ngừng gõ vài giây. Không tô màu vào văn bản.
  var remindTimer = null, lastReminded = null;
  function scheduleRemind() {
    if (remindTimer) clearTimeout(remindTimer);
    remindTimer = setTimeout(remind, REMIND_DELAY);
  }
  function remind() {
    if (state.busy || state.fixing) { scheduleRemind(); return P.resolve(); }
    var notes = loadMemory();
    if (!notes.length && !state.issues.some(function (i) { return i.kind === "memory"; })) return P.resolve();
    return state.adapter.getText(100000000).then(function (res) {
      if (state.busy || state.fixing) { scheduleRemind(); return; }
      var stamp = notes.join("\n") + "\u0001" + res.text;
      if (stamp === lastReminded) return;
      lastReminded = stamp;
      var old = {}, changed = false, now = [];
      state.issues.forEach(function (i) { if (i.kind === "memory" && !i.done) old[memoryKey(i)] = i; });
      memoryIssues(res, false).forEach(function (is) {
        var k = memoryKey(is), prev = old[k];
        delete old[k];
        if (prev) { prev.search = is.search; prev.pos = is.pos; }
        if (!prev || prev.suggestions.join() !== is.suggestions.join()) changed = true;
        if (prev) prev.suggestions = is.suggestions; else is.unmarked = true;
        now.push(prev || is);
      });
      if (Object.keys(old).length) changed = true;
      if (!changed) return;
      state.issues = state.issues.filter(function (i) { return i.kind !== "memory"; }).concat(now);
      render();
    }).then(null, function () { /* soát ngầm: lỗi thì thôi, nút kiểm tra vẫn báo lỗi */ });
  }

  function updateMemoryInfo() {
    var n = loadMemory().length, open = openIssues().filter(function (i) { return i.kind === "memory"; }).length;
    $("btnMemory").style.display = n ? "" : "none";
    $("btnMemory").textContent = (state.memOpen ? "Ẩn " : "Xem ") + n + " điều đã nhớ";
    $("memoryAlert").textContent = open ? open + " chỗ cần xem lại" : "";
    $("memoryAlert").style.display = open ? "" : "none";
    $("memoryList").style.display = n && state.memOpen ? "block" : "none";
    $("btnCloud").textContent = connected() ? state.cloud || "" : "Lưu lên GitHub";
  }
  function renderMemory() {
    var box = $("memoryList");
    box.innerHTML = "";
    loadMemory().forEach(function (note) {
      var row = el("div", "mem"), tx = el("div", "tx");
      tx.appendChild(el("div", "", note));
      tx.appendChild(el("div", "muted", MemoryChecker.describe(MemoryChecker.parse(note))));
      row.appendChild(tx);
      var del = button("Xóa", "", function () { forget(note); });
      del.title = "Quên điều này, không nhắc nữa";
      row.appendChild(del);
      box.appendChild(row);
    });
    updateMemoryInfo();
  }
  function teach() {
    if (state.busy) return;
    if (!window.MemoryChecker) { setStatus("Chưa tải xong phần ghi nhớ. Đóng mở lại khung add-in rồi thử lại.", "err"); return; }
    var text = trim($("teachInput").value), notes = loadMemory();
    if (!text) { setStatus("Hãy gõ điều cần nhớ vào ô \"Dạy AI ghi nhớ\" rồi bấm Dạy.", "err"); return; }
    if (text.length > 300) { setStatus("Điều này dài quá 300 chữ cái. Hãy tách ra dạy từng điều ngắn.", "err"); return; }
    var r = MemoryChecker.add(notes, text);
    if (r.notes.length > MEMORY_MAX) { setStatus("Đã đủ " + MEMORY_MAX + " điều. Hãy xóa bớt điều cũ trước khi dạy thêm.", "err"); return; }
    if (!changeMemory(r.notes, { op: "add", text: r.parsed.text })) { setStatus("Máy không cho lưu điều này (bộ nhớ của Word bị chặn hoặc đã đầy).", "err"); return; }
    $("teachInput").value = "";
    $("teachInput").style.height = "auto";
    state.memOpen = true;
    renderMemory();
    var old = r.replaced.filter(function (x) { return x !== r.parsed.text; });
    pushMemory("Đã nhớ. " + MemoryChecker.describe(r.parsed) + "." + (old.length ? "\nThay cho điều cũ: \"" + old.join("\", \"") + "\"." : ""));
    remind();
  }
  function forget(note) {
    if (!changeMemory(loadMemory().filter(function (x) { return x !== note; }), { op: "del", text: note })) { setStatus("Máy không cho lưu thay đổi này.", "err"); return; }
    renderMemory();
    pushMemory("Đã quên: \"" + note + "\". Muốn nhớ lại thì dạy lại câu này.");
    remind();
  }
  function growBox() { this.style.height = "auto"; this.style.height = Math.min(this.scrollHeight, 120) + "px"; }

  // ------------------------------------------------------------------
  // Cài đặt
  // ------------------------------------------------------------------
  function toggleSettings(force) {
    var box = $("settings");
    var show = force === true || (force !== false && box.style.display !== "block");
    box.style.display = show ? "block" : "none";
    if (show) {
      $("apiKey").value = store(KEYS.apiKey) || "";
      $("model").value = store(KEYS.model) || "claude-sonnet-5-5";
      $("legalModel").value = store(KEYS.legalModel) || "claude-sonnet-5-5";
      $("skipForeign").checked = skipForeign();
      $("ghRepo").value = defaultRepo();
      $("ghToken").value = store(KEYS.ghToken) || "";
      loadFormatSettings();
      updateDictInfo();
    }
  }
  function updateDictInfo() {
    var n = Object.keys(loadDict()).length;
    $("dictInfo").textContent = "Từ điển riêng của bạn có " + n + " từ.";
  }
  function saveSettings() {
    var key = $("apiKey").value.replace(/\s/g, "");
    store(KEYS.apiKey, key || null);
    store(KEYS.model, $("model").value);
    store(KEYS.legalModel, $("legalModel").value);
    store(KEYS.skip, $("skipForeign").checked ? "1" : "0");
    saveFormatSettings();
    refreshAiPills();
    var done = connected() && $("ghToken").value.replace(/\s/g, "") === store(KEYS.ghToken) ? "Đã lưu cài đặt." : "";
    setStatus("Đang lưu cài đặt…");
    saveGithubSettings().then(function (err) {
      if (err) { setStatus("Chưa kết nối được kho GitHub. " + err, "err"); return; }
      toggleSettings(false);
      setStatus(done || "Đã lưu cài đặt." + (connected() ? " Đã kết nối kho GitHub, máy này đang nhớ " + loadMemory().length + " điều." : ""), "ok");
    });
  }
  function clearDict() {
    saveDict({});
    updateDictInfo();
    setStatus("Đã xóa từ điển riêng.", "ok");
  }

  // ------------------------------------------------------------------
  // Khởi động
  // ------------------------------------------------------------------
  function start(inWord) {
    state.inWord = inWord;
    state.adapter = inWord ? WordDoc : DemoDoc;
    try {
      state.canComment = inWord && Office.context.requirements.isSetSupported("WordApi", "1.4");
    } catch (e) { state.canComment = false; }
    if (!inWord) {
      $("demo").style.display = "block";
      if (window.ManifestTool) ManifestTool.init();
    }
    $("btnQuick").onclick = runQuick;
    $("btnAI").onclick = runAI;
    $("btnLegal").onclick = runLegal;
    $("btnFmtCheck").onclick = function () { runFormatCheck(); };
    $("btnFmtApply").onclick = runFormatApply;
    $("btnFixAll").onclick = fixAll;
    $("btnClear").onclick = clearHighlights;
    $("btnSettings").onclick = function () { toggleSettings(); };
    $("btnSave").onclick = saveSettings;
    $("btnClearDict").onclick = clearDict;
    $("btnCredit").onclick = checkCredit;
    $("btnDeadline").onclick = runDeadline;
    $("btnSummary").onclick = function () { runQa("Tóm tắt", true); };
    $("btnAsk").onclick = function () { runQa($("qaInput").value, false); };
    $("qaInput").onkeydown = function (e) {
      if ((e.key === "Enter" || e.keyCode === 13) && !e.shiftKey) { e.preventDefault(); state.lastTile = $("btnAsk"); runQa($("qaInput").value, false); }
    };
    $("btnQaCopy").onclick = copyQa;
    $("btnQaClose").onclick = function () { $("qa").style.display = "none"; };
    $("btnTopup").onclick = openBilling;
    if ($("btnHelp")) $("btnHelp").onclick = function () { openLink(HELP_URL); };
    var qs = $("quickAsk") ? $("quickAsk").getElementsByTagName("button") : [];
    for (var i = 0; i < qs.length; i++) qs[i].onclick = function () {
      if (state.busy) return;
      $("qaInput").value = this.getAttribute("data-q");
      runQa($("qaInput").value, false);
    };
    $("qaInput").oninput = growBox;
    $("btnTeach").onclick = teach;
    $("teachInput").oninput = growBox;
    $("teachInput").onkeydown = function (e) {
      if ((e.key === "Enter" || e.keyCode === 13) && !e.shiftKey && !e.isComposing) { e.preventDefault(); teach(); }
    };
    $("btnCloud").onclick = function () { if (connected()) syncMemory().then(function (err) { if (err) setStatus(err, "err"); }); else openGithubSetup(); };
    $("btnGhRepo").onclick = function () { openLink("https://github.com/new?name=ra-soat-ghi-nho&visibility=private"); };
    $("btnGhToken").onclick = function () {
      openLink("https://github.com/settings/personal-access-tokens/new?name=ra-soat-van-ban&expires_in=366&contents=write");
    };
    $("btnGhShare").onclick = function () {
      openLink("https://github.com/settings/personal-access-tokens/new?name=" + encodeURIComponent("ra-soat-chi-xem") + "&expires_in=366&contents=read");
    };
    $("btnMemory").onclick = function () { state.memOpen = !state.memOpen; updateMemoryInfo(); };
    if (!inWord) $("demoText").oninput = scheduleRemind;
    trackTiles();
    refreshAiPills();
    watchScope(inWord);
    updateUsageInfo();
    render();
    if (window.MemoryChecker) { renderMemory(); remind(); syncMemory(); }
  }

  // Số phiên bản 1.x.y: x tăng khi thêm tính năng, y tăng khi sửa lỗi (mã commit chỉ dùng để Word tự tải bản mới)
  var VERSION_NO = "1.4.0", VERSION_DATE = "28/12/2026";
  if (document.getElementById("versionInfo")) {
    document.getElementById("versionInfo").textContent = "Phiên bản " + VERSION_NO;
    document.getElementById("versionInfo").title = "Cập nhật ngày " + VERSION_DATE + (window.__addinVersion ? " · mã " + window.__addinVersion : "");
  }
  var ready = window.__officeReady || (window.Office && Office.onReady ? Office.onReady() : null);
  if (ready && ready.then) {
    ready.then(function (info) { start(!!(info && info.host === Office.HostType.Word)); },
      function () { start(false); });
  } else {
    // office.js không tải được (đang mở ngoài Word hoặc mất mạng) -> chế độ thử
    if (!P) { document.body.innerHTML = "Trình duyệt quá cũ, hãy mở bằng Chrome hoặc Edge."; return; }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { start(false); });
    else start(false);
  }
})();
