const { ACCOUNTS_URL, CLIENT_ID } = require("./zohoAuth");

exports.handler = async function (event) {
  const params = event.queryStringParameters || {};
  const host = event.headers.host || "localhost:8889";
  const protocol = event.headers["x-forwarded-proto"] || "http";
  
  const redirectUri = process.env.URL
    ? process.env.URL + "/.netlify/functions/oauthCallback"
    : `${protocol}://${host}/.netlify/functions/oauthCallback`;

  const clientId = params.client_id || CLIENT_ID;

  const authUrl =
    `${ACCOUNTS_URL}/oauth/v2/auth?` +
    `scope=ZohoBooks.fullaccess.all,ZohoCRM.modules.leads.READ,ZohoCRM.modules.deals.READ,ZohoCRM.modules.quotes.READ,ZohoCRM.modules.contacts.READ,ZohoCRM.modules.accounts.READ,ZohoCRM.modules.products.READ,ZohoCRM.modules.salesorders.READ,ZohoCRM.modules.purchaseorders.READ,ZohoCRM.modules.invoices.READ,ZohoCRM.modules.ALL&` +
    `client_id=${clientId}&` +
    `response_type=code&` +
    `redirect_uri=${encodeURIComponent(redirectUri)}&` +
    `access_type=offline&` +
    `prompt=consent`;

  return {
    statusCode: 302,
    headers: { Location: authUrl },
    body: "",
  };
};
