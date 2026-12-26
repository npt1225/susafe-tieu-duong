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

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Chỉ nhận POST.' });
    if (!process.env.APP_PASSWORD) return res.status(500).json({ error: 'Chưa đặt biến APP_PASSWORD trên Vercel.' });
    if (req.headers['x-pass'] !== process.env.APP_PASSWORD) return res.status(401).json({ error: 'Sai mật khẩu.' });

    const path = PATHS[req.query.type];
    if (!path || !Array.isArray(req.body) || req.body.length !== 1) return res.status(400).json({ error: 'Dữ liệu không hợp lệ.' });

    const token = await layToken();
    const r = await fetch(`${BASE}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'api-key': process.env.MISA_API_KEY },
      body: JSON.stringify(req.body),
    });
    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = { success: false, error: text.slice(0, 500) }; }
    if (!r.ok) {
      if (r.status === 401) cache = { token: '', exp: 0 };
      return res.status(r.status).json({ error: 'MISA trả lỗi ' + r.status + ': ' + JSON.stringify(data).slice(0, 300) });
    }
    res.status(200).json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};