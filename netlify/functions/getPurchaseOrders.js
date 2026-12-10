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
    const page = params.page || 1;
    const perPage = params.per_page || 100;
    const status = params.status || "";
    const search = params.search || "";

    let endpoint = `/purchaseorders?page=${page}&per_page=${perPage}`;
    if (status && status !== "all") {
      endpoint += `&status=${encodeURIComponent(status)}`;
    }
    if (search) {
      endpoint += `&search_text=${encodeURIComponent(search)}`;
    }

    const result = await apiRequest("GET", endpoint);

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
