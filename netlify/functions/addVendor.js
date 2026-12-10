const { apiRequest } = require("./zohoAuth");

exports.handler = async function (event) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const contactName = String(body.contact_name || "").trim().toUpperCase();
    const email = String(body.email || "").trim();

    if (!contactName) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: true, message: "contact_name is required" }),
      };
    }

    const payload = {
      contact_name: contactName,
      contact_type: "vendor",
    };
    if (email) {
      payload.contact_persons = [{ email, is_primary_contact: true }];
    }

    const res = await apiRequest("POST", "/contacts", payload);
    return {
      statusCode: res.status,
      headers,
      body: JSON.stringify(res.data),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: true, message: err.message }),
    };
  }
};
