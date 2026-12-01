// Dán vào Google Sheet: Tiện ích mở rộng > Apps Script > dán code > Triển khai > Ứng dụng web
// (Thực thi bằng: Tôi | Ai có quyền truy cập: Bất kỳ ai) rồi copy link dán vào ENDPOINT trong tu-van.html
function doPost(e) {
  var d = JSON.parse(e.postData.contents);
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sh.getLastRow() === 0) {
    sh.appendRow(["STT","Mã","Thời gian","Họ tên","SĐT","Tuổi","Tình trạng bệnh","File xét nghiệm","Toa thuốc","Trạng thái"]);
  }
  var it = DriveApp.getFoldersByName("SUSAFE_HoSo");
  var folder = it.hasNext() ? it.next() : DriveApp.createFolder("SUSAFE_HoSo");
  function save(list) {
    return (list || []).map(function (f) {
      var blob = Utilities.newBlob(Utilities.base64Decode(f.data), f.type, d.code + "_" + f.name);
      return folder.createFile(blob).getUrl();
    }).join("\n");
  }
  sh.appendRow([sh.getLastRow(), d.code, d.time, d.name, "'" + d.phone, d.age, d.cond, save(d.labs), save(d.rx), "Chưa tư vấn"]);
  return ContentService.createTextOutput("ok");
}