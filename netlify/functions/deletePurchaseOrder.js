const { apiRequest } = require("./zohoAuth");

exports.handler = async function (event) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  try {
    const params = event.queryStringParameters || {};
    const body = JSON.parse(event.body || "{}");
    const purchaseorder_id = params.purchaseorder_id || body.purchaseorder_id || body.id;

    if (!purchaseorder_id) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: true, message: "purchaseorder_id is required" }),
      };
    }

    const result = await apiRequest("DELETE", `/purchaseorders/${purchaseorder_id}`);

    return {
      statusCode: result.status,
      headers,
      body: JSON.stringify(result.data),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: true, message: err.message }),
    };
  }
};
