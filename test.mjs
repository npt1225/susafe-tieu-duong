const API_KEY = "crm_01a28daec67d7fa181def1687bba2cd101a28daec67d733c831baa2ba8ab8c46";
const SECRET = "NfnRWh1CqAzTapymcE4pVzMzAY96BWyKz/WubEsDv8I=";
const base = "https://developer.misa.vn/apis/amiscrm/v1";

const t = await fetch(base + "/Account", {
  method: "POST",
  headers: { "Content-Type": "application/json", "api-key": API_KEY },
  body: JSON.stringify({ client_id: "HUONGDANDUNGTHUOC", client_secret: SECRET }),
});
const tj = await t.json();
console.log("Token:", JSON.stringify(tj).slice(0, 300));

const token = tj.access_token || tj.token || tj.data?.access_token;
const r = await fetch(base + "/Customers?page=1&pageSize=3", {
  headers: { Authorization: "Bearer " + token, "api-key": API_KEY },
});
console.log(JSON.stringify(await r.json(), null, 2));