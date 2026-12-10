const { ACCOUNTS_URL, CLIENT_ID, CLIENT_SECRET, saveTokens } = require("./zohoAuth");

exports.handler = async function (event) {
  const code = (event.queryStringParameters || {}).code;
  if (!code) {
    return { statusCode: 400, body: "Missing authorization code" };
  }

  const host = event.headers.host || "localhost:8889";
  const protocol = event.headers["x-forwarded-proto"] || "http";

  const redirectUri = process.env.URL
    ? process.env.URL + "/.netlify/functions/oauthCallback"
    : `${protocol}://${host}/.netlify/functions/oauthCallback`;

  const url = `${ACCOUNTS_URL}/oauth/v2/token?` +
    `code=${code}&` +
    `client_id=${CLIENT_ID}&` +
    `client_secret=${CLIENT_SECRET}&` +
    `redirect_uri=${encodeURIComponent(redirectUri)}&` +
    `grant_type=authorization_code`;

  const res = await fetch(url, { method: "POST" });
  const data = await res.json();

  if (!data.refresh_token) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "text/html" },
      body: `<h2>Error getting tokens</h2><pre>${JSON.stringify(data, null, 2)}</pre>`,
    };
  }

  data.expires_at = Date.now() + (data.expires_in || 3600) * 1000;
  saveTokens(data);

  return {
    statusCode: 200,
    headers: { "Content-Type": "text/html" },
    body: `<div style="font-family:sans-serif; text-align:center; padding:50px; background:#080d1a; color:#fff;">
            <h2 style="color:#00c896;">✅ Zoho Authorization Successful!</h2>
            <p style="color:#94a3c0;">Connected to Organization 918798701. You can close this tab and refresh your Hotel Booking System.</p>
            <script>setTimeout(() => window.close(), 3000);</script>
           </div>`,
  };
};
