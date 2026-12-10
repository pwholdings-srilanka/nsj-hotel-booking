const { apiRequest } = require("./zohoAuth");

const MODULE_API = "cm_booking_master_data";

exports.handler = async function (event) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  try {
    if (event.httpMethod === "GET") {
      const res = await apiRequest("GET", `/${MODULE_API}?per_page=200`);
      const records = (res.data && res.data.module_records) || [];

      const clients = [];
      const markets = [];
      const agents = {};
      const categories = [];
      const mapped = [];

      for (const rec of records) {
        const type = String(rec.cf_data_type || "").trim().toUpperCase();
        const value = String(rec.cf_value || rec.record_name || "").trim().toUpperCase();
        const market = String(rec.cf_market || "").trim().toUpperCase();
        const id = rec.module_record_id;

        if (!type || !value) continue;
        mapped.push({ id, type, value, market });

        if (type === "CLIENT" && !clients.includes(value)) {
          clients.push(value);
        } else if (type === "MARKET" && !markets.includes(value)) {
          markets.push(value);
        } else if (type === "AGENT") {
          const m = market || "OTHER";
          if (!agents[m]) agents[m] = [];
          if (!agents[m].includes(value)) agents[m].push(value);
        } else if (type === "ROOM_CATEGORY" && !categories.includes(value)) {
          categories.push(value);
        }
      }

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          code: 0,
          clients,
          markets,
          agents,
          categories,
          records: mapped,
        }),
      };
    }

    if (event.httpMethod === "POST") {
      const body = JSON.parse(event.body || "{}");
      const type = String(body.type || "").trim().toUpperCase();
      const value = String(body.value || "").trim().toUpperCase();
      const market = String(body.market || "").trim().toUpperCase();

      if (!type || !value) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: true, message: "type and value are required" }),
        };
      }

      const payload = {
        record_name: `${type}: ${value}`,
        cf_data_type: type,
        cf_market: market,
        cf_value: value,
      };

      const res = await apiRequest("POST", `/${MODULE_API}`, payload);
      return {
        statusCode: res.status,
        headers,
        body: JSON.stringify(res.data),
      };
    }

    if (event.httpMethod === "DELETE") {
      const id = (event.queryStringParameters && event.queryStringParameters.id) || "";
      if (!id) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: true, message: "id is required" }),
        };
      }
      const res = await apiRequest("DELETE", `/${MODULE_API}/${encodeURIComponent(id)}`);
      return {
        statusCode: res.status,
        headers,
        body: JSON.stringify(res.data),
      };
    }

    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: true, message: "Method not allowed" }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: true, message: err.message }),
    };
  }
};
