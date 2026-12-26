// Vercel Serverless Function: /api/misa-write  (ghi lên MISA)
// Dùng đúng các biến môi trường của misa-customers.js:
//   MISA_APP_ID, MISA_SECRET, MISA_API_KEY, APP_PASSWORD
//   POST /api/misa-write?type=customer   body: [ {khách hàng} ]
//   POST /api/misa-write?type=order      body: [ {đơn hàng} ]

const BASE = 'https://developer.misa.vn/apis/amiscrm/v1';
const PATHS = { customer: 'Customers', order: 'SaleOrders' };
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
    if (!process.env.APP_PASSWORD) return res.status(500).json({ error: 'Chưa đặt biến APP_PASSWORD trên Vercel.' });
    if (req.headers['x-pass'] !== process.env.APP_PASSWORD) return res.status(401).json({ error: 'Sai mật khẩu.' });

    // GET ?type=products&page=1  -> danh sách hàng hóa kèm giá
    const list = req.method === 'GET' && ['products', 'orders'].includes(req.query.type);
    const path = list ? (req.query.type === 'orders' ? 'SaleOrders' : 'Products') : PATHS[req.query.type];
    if (!list && (!(req.method === 'POST' || (req.method === 'PUT' && req.query.type === 'customer' && req.body?.[0]?.id)) || !path || !Array.isArray(req.body) || req.body.length !== 1)) return res.status(400).json({ error: 'Dữ liệu không hợp lệ.' });

    const n = parseInt(req.query.page, 10);
    const page = n >= 0 ? n : 1; // cho phép page=0
    const r = list
      ? await goiMisa(`${BASE}/${path}?page=${page}&pageSize=100&orderBy=modified_date&isDescending=true`)
      : await goiMisa(`${BASE}/${path}`, { method: req.method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req.body) });
    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = { success: false, error: text.slice(0, 500) }; }
    if (!r.ok) {
      // 401 dành riêng cho sai mật khẩu, lỗi xác thực phía MISA trả 502
      return res.status(r.status === 401 ? 502 : r.status).json({ error: 'MISA trả lỗi ' + r.status + ': ' + JSON.stringify(data).slice(0, 300) });
    }
    res.status(200).json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};