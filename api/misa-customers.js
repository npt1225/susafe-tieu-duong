// Vercel Serverless Function: /api/misa-customers
// Mọi bí mật nằm ở Vercel > Settings > Environment Variables, KHÔNG nằm trong file này.
//
//   MISA_APP_ID    = HUONGDANDUNGTHUOC
//   MISA_SECRET    = Mã bảo mật (mã mới sau khi bấm "Tạo mã mới")
//   MISA_API_KEY   = api-key do MISA cấp
//   APP_PASSWORD   = mật khẩu bạn tự đặt, để chỉ người của bạn bấm được nút tải
//
// Cách gọi:
//   /api/misa-customers?page=1&pageSize=100   -> danh sách khách hàng
//   /api/misa-customers?code=KH0001634        -> một khách theo mã

const BASE = 'https://developer.misa.vn/apis/amiscrm/v1';
let cache = { token: '', exp: 0 };

async function layToken() {
  if (cache.token && Date.now() < cache.exp) return cache.token;
  const { MISA_APP_ID, MISA_SECRET, MISA_API_KEY } = process.env;
  if (!MISA_APP_ID || !MISA_SECRET || !MISA_API_KEY) {
    throw new Error('Thiếu biến môi trường MISA_APP_ID / MISA_SECRET / MISA_API_KEY trên Vercel.');
  }
  const r = await fetch(BASE + '/Account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': MISA_API_KEY },
    body: JSON.stringify({ client_id: MISA_APP_ID, client_secret: MISA_SECRET }),
  });
  const j = await r.json().catch(() => ({}));
  const token = (typeof j.data === 'string' && j.data) || j.access_token || j.token || (j.data && (j.data.access_token || j.data.token));
  if (!r.ok || !token) {
    throw new Error('Lấy token thất bại (' + r.status + '): ' + JSON.stringify(j).slice(0, 300));
  }
  cache = { token, exp: Date.now() + 50 * 60 * 1000 };
  return token;
}

// Token hết hạn sớm (MISA trả 401) thì lấy token mới và gọi lại đúng một lần
async function goiMisa(url, opt = {}) {
  const goi = async () => fetch(url, {
    ...opt,
    headers: { ...opt.headers, Authorization: 'Bearer ' + (await layToken()), 'api-key': process.env.MISA_API_KEY },
  });
  let r = await goi();
  if (r.status === 401) { cache = { token: '', exp: 0 }; r = await goi(); }
  return r;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!process.env.APP_PASSWORD) throw Object.assign(new Error('Chưa đặt biến APP_PASSWORD trên Vercel.'), { code: 500 });
    if (req.headers['x-pass'] !== process.env.APP_PASSWORD) throw Object.assign(new Error('Sai mật khẩu.'), { code: 401 });

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 100));

    const code = req.query.code ? String(req.query.code).trim() : '';
    if (req.query.code !== undefined && !/^[\w.\-]{1,40}$/.test(code)) throw Object.assign(new Error('Mã khách hàng không hợp lệ.'), { code: 400 });
    const url = code
      ? `${BASE}/Customers/code?code=${encodeURIComponent(code)}`
      : `${BASE}/Customers?page=${page}&pageSize=${pageSize}&orderBy=modified_date&isDescending=${req.query.desc === '0' ? 'false' : 'true'}`;
    const r = await goiMisa(url);
    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 500) }; }
    if (!r.ok) {
      // 401 dành riêng cho sai mật khẩu, lỗi xác thực phía MISA trả 502
      return res.status(r.status === 401 ? 502 : r.status).json({ error: 'MISA trả lỗi ' + r.status + ': ' + JSON.stringify(data).slice(0, 300) });
    }
    res.status(200).json(data);
  } catch (e) {
    res.status(e.code || 500).json({ error: e.message });
  }
};