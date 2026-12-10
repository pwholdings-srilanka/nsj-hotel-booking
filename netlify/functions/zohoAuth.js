const fs = require("fs");
const path = require("path");
const TOKENS_PATH = path.join(__dirname, "tokens.json");

const CLIENT_ID = process.env.ZOHO_CLIENT_ID || "1000.UUT5QXU72M81TOLBN39WH14N46FGNH";
const CLIENT_SECRET = process.env.ZOHO_CLIENT_SECRET || "436f985ecf463bc3da2c88b84ce97d797589a2814a";
const ORG_ID = process.env.ZOHO_ORG_ID || "918798701";

const ACCOUNTS_URL = "https://accounts.zoho.com";
const API_URL = "https://www.zohoapis.com/books/v3";

var cachedToken = null;
var cachedTokenExpiresAt = 0;

function getStoredTokens() {
  if (process.env.ZOHO_REFRESH_TOKEN) {
    return {
      refresh_token: process.env.ZOHO_REFRESH_TOKEN,
      access_token: process.env.ZOHO_ACCESS_TOKEN || "",
      expires_at: parseInt(process.env.ZOHO_EXPIRES_AT || "0", 10),
    };
  }
  try {
    if (fs.existsSync(TOKENS_PATH)) {
      return JSON.parse(fs.readFileSync(TOKENS_PATH, "utf8"));
    }
  } catch (_) {}
  return null;
}

function saveTokens(tokens) {
  cachedToken = tokens.access_token;
  cachedTokenExpiresAt = tokens.expires_at;
  if (!process.env.ZOHO_REFRESH_TOKEN) {
    fs.writeFileSync(TOKENS_PATH, JSON.stringify(tokens, null, 2));
  }
}

async function refreshAccessToken(refreshToken) {
  const url = `${ACCOUNTS_URL}/oauth/v2/token?refresh_token=${refreshToken}&client_id=${CLIENT_ID}&client_secret=${CLIENT_SECRET}&grant_type=refresh_token`;
  const res = await fetch(url, { method: "POST" });
  const data = await res.json();
  if (!data.access_token) {
    throw new Error("Failed to refresh token: " + JSON.stringify(data));
  }
  cachedToken = data.access_token;
  cachedTokenExpiresAt = Date.now() + (data.expires_in || 3600) * 1000;
  var tokens = getStoredTokens() || {};
  tokens.access_token = data.access_token;
  tokens.expires_at = cachedTokenExpiresAt;
  saveTokens(tokens);
  return data.access_token;
}

async function getAccessToken() {
  if (cachedToken && cachedTokenExpiresAt && Date.now() < cachedTokenExpiresAt - 60000) {
    return cachedToken;
  }
  var tokens = getStoredTokens();
  if (!tokens || !tokens.refresh_token) {
    throw new Error("No OAuth tokens found. Please authorize Zoho connection.");
  }
  if (tokens.access_token && tokens.expires_at && Date.now() < tokens.expires_at - 60000) {
    cachedToken = tokens.access_token;
    cachedTokenExpiresAt = tokens.expires_at;
    return tokens.access_token;
  }
  return await refreshAccessToken(tokens.refresh_token);
}

async function apiRequest(method, endpoint, body) {
  var accessToken = await getAccessToken();
  var separator = endpoint.includes("?") ? "&" : "?";
  var url = `${API_URL}${endpoint}${separator}organization_id=${ORG_ID}`;
  var options = {
    method,
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      "Content-Type": "application/json",
    },
  };
  if (body) options.body = JSON.stringify(body);
  var res = await fetch(url, options);
  var text = await res.text();
  var parsed;
  try { parsed = JSON.parse(text); } catch (_) { parsed = text; }
  return { status: res.status, data: parsed };
}

var cachedPurchaseAccountId = null;

async function getPurchaseAccountId() {
  if (cachedPurchaseAccountId) return cachedPurchaseAccountId;
  try {
    const res = await apiRequest("GET", "/chartofaccounts?filter_by=AccountType.Expense");
    if (res.status === 200 && res.data && res.data.chartofaccounts && res.data.chartofaccounts.length > 0) {
      const accounts = res.data.chartofaccounts;
      const match = accounts.find(a => /cost of goods|purchase|hotel|lodging|direct expense/i.test(a.account_name)) || accounts[0];
      if (match && match.account_id) {
        cachedPurchaseAccountId = match.account_id;
        return cachedPurchaseAccountId;
      }
    }
  } catch (_) {}

  try {
    const res2 = await apiRequest("GET", "/chartofaccounts");
    if (res2.status === 200 && res2.data && res2.data.chartofaccounts) {
      const exp = res2.data.chartofaccounts.find(a => a.account_type === "expense" || a.account_type === "cost_of_goods_sold");
      if (exp && exp.account_id) {
        cachedPurchaseAccountId = exp.account_id;
        return cachedPurchaseAccountId;
      }
    }
  } catch (_) {}

  return null;
}

module.exports = {
  getAccessToken,
  apiRequest,
  getPurchaseAccountId,
  ORG_ID,
  ACCOUNTS_URL,
  CLIENT_ID,
  CLIENT_SECRET,
  TOKENS_PATH,
  saveTokens
};
