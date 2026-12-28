# Rà Soát Văn Bản — Add-in soát văn bản cho Microsoft Word

Rà Soát Văn Bản (trước đây tên là Chính Tả Việt) là công cụ gắn vào Word, giúp soát lỗi chính tả tiếng Việt, kiểm tra căn cứ pháp lý, thể thức văn bản và thời hạn tố tụng. Có thêm AI để rà soát toàn văn bản, tóm tắt và trả lời câu hỏi về văn bản.

Hướng dẫn này dành cho **người mới**, đọc lần lượt từ trên xuống là dùng được.

---

## 1. Add-in làm được gì?

Khung add-in chia làm 3 nhóm nút. Nút có nhãn **AI** cần API key (xem mục 4). Các nút còn lại miễn phí, chạy ngay trên máy và không gửi văn bản đi đâu.

**Nhóm Soát lỗi**

| Nút | Việc làm | Cần API key? |
| --- | --- | --- |
| 🤖 **AI rà soát toàn diện** | AI đọc cả văn bản, tìm lỗi chính tả, dùng từ, ngữ pháp, dấu câu. Tìm cả lỗi **giữa các phần**: tên người viết không thống nhất, số liệu và ngày tháng mâu thuẫn, đánh số mục sai, dẫn chiếu sai | Có |
| ⚡ **Kiểm tra nhanh** | Bắt lỗi chính tả, lỗi gõ phím và Telex, nhầm hỏi/ngã (đả → đã), nhầm s/x, ch/tr, d/gi/r, l/n theo từ ngữ nghiệp vụ (sác minh → xác minh, chích xuất → trích xuất, tạm dam → tạm giam), lặp từ (của của), lỗi dấu câu và khoảng trắng (nhận ,sau → nhận, sau). Soát cả dòng chữ IN HOA | Không |
| ⚖️ **Căn cứ pháp lý** | Kiểm tra số hiệu, năm ban hành, hiệu lực của luật và nghị định được viện dẫn. AI tra cứu web để đối chiếu nội dung điều khoản | Phần AI cần |

**Nhóm Nghiệp vụ & thể thức**

| Nút | Việc làm | Cần API key? |
| --- | --- | --- |
| ⏱️ **Tính thời hạn** | Tính thời hạn tạm giữ, tạm giam, điều tra (01 tháng = 30 ngày, Điều 134 BLTTHS), so với mức tối đa, báo thời hạn sắp hết | Không |
| 📄 **Soát thể thức** | Liệt kê lỗi trình bày: Quốc hiệu, số ký hiệu, ngày tháng, căn cứ, nơi nhận, phông chữ, lề trang | Không |
| ✨ **Tự chỉnh thể thức** | Tự đổi phông, cỡ chữ, đậm/nghiêng, căn lề, thụt dòng, giãn dòng, lề trang, số trang | Không |

**Nhóm Hỏi AI về văn bản**

| Nút | Việc làm | Cần API key? |
| --- | --- | --- |
| 📝 **Tóm tắt văn bản** | Tóm tắt nội dung chính, lập bảng nhiệm vụ (ai làm gì, hạn khi nào), liệt kê các mốc thời gian | Có |
| Ô **Hỏi bất cứ điều gì…** | Gõ câu hỏi về văn bản rồi bấm ➤. Có sẵn 3 câu hỏi mẫu: *Giao việc cho ai?*, *Các mốc thời hạn?*, *Ai ký, gửi đâu?* | Có |

**Nhóm Dạy AI ghi nhớ**

| Ô | Việc làm | Cần API key? |
| --- | --- | --- |
| 🧠 Ô **Gõ chức vụ, cấp bậc, họ tên đúng…** | Dạy một lần, add-in nhớ và tự nhắc khi văn bản viết khác đi. Cách dùng xem mục 3 | Không |

---

## 2. Cài đặt

**Cần có:** máy tính Windows, Microsoft Word (tốt nhất là Microsoft 365), mạng Internet.

### Cách nhanh — dùng bộ cài (khuyên dùng, khoảng 1 phút)

1. Tải bộ cài: **[CaiDat-RaSoatVanBan.exe](https://github.com/Huybinh1991/chinh-ta-viet/releases/latest/download/CaiDat-RaSoatVanBan.exe)** (hoặc vào trang [Releases](https://github.com/Huybinh1991/chinh-ta-viet/releases/latest)).
2. **Đóng hết Word**, rồi bấm đúp vào file vừa tải.
3. Nếu Windows hiện *"Windows đã bảo vệ máy tính của bạn"*: bấm **Thông tin bổ sung (More info)** → **Vẫn chạy (Run anyway)**. Bộ cài chưa có chữ ký số nên Windows hỏi lại, không phải virus.
4. Bấm **Tiếp tục** → để nguyên các ô đã tích → **Cài đặt** → **Hoàn tất**.
5. Mở Word: ở **góc phải** tab **Trang đầu (Home)** có nút **Rà soát văn bản**. Có thêm tab **Chính Tả Việt** là bản offline (dùng khi không có mạng).

Bộ cài không cần quyền quản trị, không phải chia sẻ thư mục hay vào Trung tâm Tin cậy. Muốn gỡ: **Cài đặt Windows → Ứng dụng → Rà Soát Văn Bản → Gỡ cài đặt**.

> Máy đã cài theo cách thủ công bên dưới thì **không cần** chạy bộ cài. Nếu chạy cả hai mà thấy 2 nút giống nhau, gỡ một cách đi.

### Cách thủ công (khoảng 10 phút)

Dùng khi máy không cho chạy file .exe.

### Bước 1 — Tải file khai báo `manifest.xml`

1. Mở trình duyệt Chrome hoặc Edge, vào địa chỉ: **https://huybinh1991.github.io/chinh-ta-viet/**
2. Trong ô màu xanh **Bước cài đặt**, bấm **⬇ Tải file manifest.xml**. File được lưu vào thư mục **Tải xuống (Downloads)**.

### Bước 2 — Tạo thư mục chia sẻ chứa file khai báo

1. Mở **File Explorer**, vào ổ `C:\`, tạo thư mục mới tên `AddinWord`.
2. Chép file `manifest.xml` vừa tải vào thư mục `C:\AddinWord`.
3. Chuột phải vào thư mục `AddinWord` → **Thuộc tính (Properties)** → tab **Chia sẻ (Sharing)** → bấm **Chia sẻ… (Share…)** → **Chia sẻ (Share)** → **Xong (Done)**.
4. Vẫn ở tab **Chia sẻ**, tìm dòng **Đường dẫn mạng (Network Path)** có dạng `\\TEN-MAY\AddinWord`. Bôi đen dòng đó rồi bấm **Ctrl + C** để chép.

### Bước 3 — Cho Word tin cậy thư mục này

1. Mở Word → **Tệp (File)** → **Tùy chọn (Options)** → **Trung tâm Tin cậy (Trust Center)** → **Cài đặt Trung tâm Tin cậy… (Trust Center Settings…)**.
2. Ở cột trái, chọn **Danh mục Phần bổ trợ Tin cậy (Trusted Add-in Catalogs)**.
3. Dán đường dẫn vừa chép vào ô **URL Danh mục (Catalog Url)** → bấm **Thêm danh mục (Add catalog)**.
4. Tích ô **Hiện trong Menu (Show in Menu)** ở dòng vừa thêm → **OK** → **OK**.
5. **Đóng hẳn Word** (tắt tất cả cửa sổ Word) rồi mở lại.

### Bước 4 — Thêm add-in vào Word

1. Trong Word, vào tab **Trang đầu (Home)** → bấm **Phần bổ trợ (Add-ins)** → **Thêm tiện ích bổ sung (More Add-ins)**.
2. Chọn tab **THƯ MỤC DÙNG CHUNG (SHARED FOLDER)** → chọn **Rà Soát Văn Bản** → bấm **Thêm (Add)**.
3. Ở **góc phải** của tab **Trang đầu** sẽ có nút **Rà soát văn bản** (biểu tượng chữ A màu xanh), bên dưới ghi "Rà Soát Văn Bản".

✅ Xong. Từ nay, mỗi lần mở Word bạn chỉ cần bấm nút **Rà soát văn bản** là khung add-in hiện ra bên phải.

> **Lưu ý:** Nút **Rà soát văn bản** bấm một lần thì mở khung, bấm lần nữa thì đóng khung. Nếu thấy có tab riêng tên "Chính Tả Việt" thì đó là **bản offline** (macro), khác với add-in này.

---

## 3. Cách dùng hằng ngày

1. Mở văn bản cần soát → bấm **Rà soát văn bản** ở tab **Trang đầu** để mở khung add-in.
2. Chọn phạm vi kiểm tra:
   - **Không bôi đen gì**: add-in kiểm tra **cả văn bản**. Góc trên khung hiện 📄 *Cả văn bản*.
   - **Bôi đen một đoạn**: add-in chỉ kiểm tra **đoạn đó**. Góc trên khung hiện ✂️ *Đoạn đang chọn*.
3. Bấm nút chức năng cần dùng. Trong lúc add-in làm việc, nút đó hiện vòng xoay.
4. Kết quả hiện thành từng **thẻ lỗi** bên dưới, chỗ lỗi trong văn bản được tô màu.

**Xử lý từng thẻ lỗi**

- **Ô chữ màu xanh lá** (gợi ý): bấm vào là chữ trong văn bản được sửa ngay.
- **Tìm**: nhảy tới chỗ lỗi trong văn bản. Bấm tiếp để tới chỗ sau.
- **Bỏ qua**: bỏ lỗi này.
- **Thêm vào từ điển**: dùng khi từ đó viết đúng, để lần sau add-in không báo nữa.
- **Ghi chú vào văn bản**: chèn một chú thích (comment) của Word tại chỗ lỗi.

**Thanh công cụ phía trên danh sách lỗi**

- **Sửa tất cả lỗi chắc chắn**: tự sửa các lỗi chính tả chỉ có một cách sửa.
- **Xóa tô màu**: bỏ màu đánh dấu. **Nên bấm trước khi in hoặc gửi văn bản.**

**Dạy AI ghi nhớ**

1. Gõ điều đúng vào ô **Dạy AI ghi nhớ**, ví dụ `Phó Thủ trưởng Cơ quan Cảnh sát điều tra Đại tá Nguyễn Văn A`, rồi bấm **Dạy**. Mỗi lần dạy một người.
2. Đọc dòng thông báo **Đã nhớ** để xem add-in tách họ tên, cấp bậc, chức vụ có đúng không. Chưa đúng thì bấm **Xóa** rồi gõ lại.
3. Từ đó, khi văn bản ghi sai cấp bậc, chức vụ hoặc sai dấu họ tên của người này, add-in **tự hiện thẻ nhắc**, không cần bấm nút nào (khung add-in phải đang mở). Bấm ô gợi ý để sửa.
4. Người đó lên cấp hoặc đổi chức vụ: dạy lại câu mới, điều cũ tự được thay.

- Có thể dạy cụm từ không có tên người, ví dụ `Công an phường Xuân Hòa`: add-in nhắc khi viết sai dấu.
- Hai người khác nhau có tên gần giống nhau thì add-in có thể nhắc nhầm. Bấm **Bỏ qua**, hoặc dạy cả hai người.
- Khi bấm nút AI (kể cả hỏi đáp), các điều đã dạy được **gửi kèm văn bản** cho Claude.

**Lưu điều đã dạy lên GitHub** (không bắt buộc, làm một lần khoảng 3 phút)

Người cài add-in **không cần** mã GitHub để dùng. Chưa kết nối thì điều đã dạy nằm trên máy đó. Kết nối rồi thì đổi máy vẫn còn, và nhiều máy cùng dùng chung một kho.

1. Trong khung add-in, bấm **Lưu lên GitHub** dưới ô Dạy AI ghi nhớ. Phần Cài đặt mở ra.
2. Bấm **Tạo kho riêng tư**, giữ mục **Private**, bấm **Create repository**. Add-in không lưu vào kho công khai, vì ở đó ai cũng đọc được họ tên và chức vụ.
3. Bấm **Tạo mã truy cập**. Ở mục **Repository access** chọn **Only select repositories** và chọn kho vừa tạo. Bấm **Generate token**, rồi chép mã bắt đầu bằng `github_pat_`.
4. Dán mã vào ô **Mã truy cập GitHub**, kiểm tra ô **Tên kho**, bấm **Lưu cài đặt**. Hiện dòng **✓ Đã khớp với GitHub** là xong.

**Cho người khác dùng chung điều đã dạy**

Chỉ người được bạn cấp mã mới xem được. Họ không cần tài khoản GitHub.

1. Vào **Cài đặt**, bấm **Tạo mã chỉ xem**. Đặt **Token name** theo tên người nhận, mỗi người một mã.
2. Ở mục **Repository access** chọn **Only select repositories** và chọn kho ghi nhớ. Bấm **Generate token**, chép mã.
3. Gửi mã và tên kho cho người đó. Họ mở **Cài đặt**, dán mã vào ô **Mã truy cập GitHub**, kiểm tra **Tên kho**, bấm **Lưu cài đặt**.
4. Muốn thôi chia sẻ: vào **github.com/settings/personal-access-tokens**, bấm vào mã của người đó và chọn **Delete**. Máy họ không nhận thêm điều mới, nhưng những điều đã nhận trước đó vẫn còn trên máy họ.

Người dùng mã chỉ xem vẫn tự dạy thêm được, nhưng điều đó chỉ nằm trên máy họ.

Mã có hạn 366 ngày. Khi hết hạn, add-in vẫn nhắc bằng bản trên máy và báo cần tạo mã mới. Mã tạo ở bước 3 của phần lập kho **sửa được kho**, nên không gửi cho ai. Khi chia sẻ, chỉ gửi mã tạo bằng nút **Tạo mã chỉ xem**.

**Mẹo**

- **Lưu văn bản trước khi bấm Tự chỉnh thể thức.** Nếu không vừa ý, bấm **Ctrl + Z** để hoàn tác.
- Thông số thể thức mặc định theo Phụ lục I Nghị định 30/2020/NĐ-CP (cỡ chữ 14, lề trái 30 mm, lề phải 15 mm…). Đơn vị có quy định riêng thì đổi trong **⚙️ Cài đặt → Thể thức văn bản**.
- Di chuột lên một nút sẽ hiện dòng giải thích nút đó làm gì.

---

## 4. Bật các nút AI (không bắt buộc)

Các nút có nhãn **AI** cần **API key** của Claude. Khi chưa có key, các nút này hiện nhãn màu cam **Cần key**.

1. Vào **platform.claude.com** và tạo tài khoản. Tài khoản này khác với tài khoản chat trên claude.ai.
2. Vào **Billing** để nạp tiền. Phí tính theo độ dài văn bản gửi đi: văn bản vài trang thường tốn vài nghìn đồng mỗi lần rà soát, văn bản dài thì nhiều hơn. Số tiền đã dùng xem ở trang Billing.
3. Vào **Settings → Privacy**, bật **Web search**. Phần AI của nút Căn cứ pháp lý cần mục này.
4. Vào **Settings → API keys** → **Create Key** → chép chuỗi bắt đầu bằng `sk-ant-`. Key chỉ hiện một lần, hãy cất kỹ và **không gửi cho ai**.
5. Trong khung add-in, bấm **⚙️ Cài đặt** (dưới cùng) → dán key vào ô **API key** → bấm **Lưu cài đặt**. Nhãn trên các nút AI đổi thành **AI** là xong.

**Theo dõi tiền trong tài khoản:** ở cuối khung add-in có ô **💳 Tài khoản AI**:
- **Kiểm tra**: xem key còn dùng được và tài khoản còn tiền không.
- **Nạp tiền**: mở trang thanh toán để nạp thêm.

> ⚠️ **Bảo mật:** khi bấm nút AI, nội dung văn bản được gửi tới máy chủ của Anthropic (công ty làm ra Claude) để xử lý. **Không dùng các nút AI với tài liệu mật.** Với văn bản có thông tin nhạy cảm, chỉ dùng các nút miễn phí (không có nhãn AI), vì các nút này chạy hoàn toàn trên máy.

---

## 5. Cập nhật phiên bản

- **Máy đã cài từ khi add-in còn tên "Chính Tả Việt":** tải file `manifest.xml` mới (mục 2, Bước 1), chép đè vào thư mục `C:\AddinWord`, rồi đóng hẳn Word và mở lại. Tên trên ruy-băng sẽ đổi thành "Rà Soát Văn Bản". Các nút và cài đặt bên trong khung giữ nguyên.

- Add-in **tự cập nhật**. Bạn không cần cài lại, chỉ cần đóng khung add-in rồi mở lại.
- Số phiên bản hiện ở góc dưới bên phải khung, ví dụ **Phiên bản 1.4.0**. Di chuột vào đó để xem ngày cập nhật.
- Cách đánh số **1.x.y**: số **x** tăng khi có tính năng mới, số **y** tăng khi sửa lỗi nhỏ.
- Nếu đổi giao diện mà Word vẫn hiện kiểu cũ: **đóng hẳn Word** rồi mở lại.
- **Bản offline** (tab **Chính Tả Việt**) không tự cập nhật. Khi máy có mạng và đã có bản mới, cuối thông báo kết quả kiểm tra sẽ hiện dòng **"ĐÃ CÓ PHIÊN BẢN MỚI"**. Khi đó tải bộ cài mới (mục 2, Cách nhanh), đóng Word rồi chạy lại. Không cần gỡ bản cũ. Bấm **Hướng dẫn** trong tab Chính Tả Việt để xem số phiên bản đang dùng.

---

## 6. Gặp sự cố

| Hiện tượng | Cách xử lý |
| --- | --- |
| Không thấy nút **Rà soát văn bản** | Nhìn sát góc phải tab **Trang đầu**. Nếu cửa sổ Word hẹp, kéo to cửa sổ ra. Vẫn không thấy thì làm lại Bước 4 |
| Không thấy tab **THƯ MỤC DÙNG CHUNG** | Kiểm tra đã tích **Hiện trong Menu** ở Bước 3, rồi đóng hẳn Word và mở lại |
| Tab **THƯ MỤC DÙNG CHUNG** trống | Kiểm tra file `manifest.xml` nằm trong `C:\AddinWord` và đường dẫn đã dán có dạng `\\TEN-MAY\AddinWord` |
| Bấm nút mà khung không hiện | Bấm lại nút **Rà soát văn bản** (bấm lần nữa là đóng/mở), đợi 5–10 giây |
| Khung add-in trắng | Kiểm tra mạng Internet, đóng khung rồi mở lại |
| Báo **"API key không đúng"** | Vào **⚙️ Cài đặt**, dán lại key, chú ý không thừa dấu cách |
| Báo **tài khoản hết tiền** | Bấm **Nạp tiền** ở ô Tài khoản AI |
| Bấm gợi ý mà văn bản không đổi | Bấm **Tìm** để xem đúng chỗ chưa, rồi sửa tay. Chụp màn hình gửi người phụ trách để sửa lỗi |

---

## 7. Lưu ý chung

- Kết quả của AI và của máy **chỉ để tham khảo**. Người soạn văn bản vẫn phải tự đối chiếu, nhất là điều luật, thời hạn và số liệu.
- **Bộ luật Hình sự (sửa đổi)** đã được Quốc hội thông qua ngày 20/11/2026 và **có hiệu lực từ ngày 01/3/2027**, số điều của nhiều tội sẽ thay đổi. Khi viện dẫn điều luật, cần chú ý thời điểm áp dụng.
- Trong Công an nhân dân, công tác văn thư thực hiện theo Thông tư 26/2019/TT-BCA (sửa đổi bởi Thông tư 35/2021/TT-BCA). Thông số trình bày mặc định của add-in lấy theo Phụ lục I Nghị định 30/2020/NĐ-CP.
- Từ điển tiếng Việt trong add-in (`vn-dict.js`) lấy từ danh sách từ Viet74K của Hồ Ngọc Đức (https://github.com/duyet/vietnamese-wordlist), giấy phép GNU GPL.
