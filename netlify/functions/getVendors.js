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
    const result = await apiRequest("GET", "/contacts?contact_type=vendor&status=active&per_page=200");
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
