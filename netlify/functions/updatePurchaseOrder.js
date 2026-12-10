const { apiRequest, getPurchaseAccountId } = require("./zohoAuth");

exports.handler = async function (event) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const params = event.queryStringParameters || {};
    const purchaseorder_id = params.purchaseorder_id || body.purchaseorder_id || body.id;

    if (!purchaseorder_id) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: true, message: "purchaseorder_id is required" }),
      };
    }

    const payload = {};
    if (body.vendor_id) payload.vendor_id = body.vendor_id;
    if (body.date) payload.date = body.date;
    if (body.delivery_date !== undefined) payload.delivery_date = body.delivery_date;
    if (body.reference_number !== undefined) payload.reference_number = body.reference_number;
    if (body.notes !== undefined) payload.notes = body.notes;
    if (body.ignore_digital_signature !== undefined) payload.ignore_digital_signature = body.ignore_digital_signature;

    if (body.line_items && Array.isArray(body.line_items) && body.line_items.length > 0) {
      const purchaseAccountId = await getPurchaseAccountId();
      payload.line_items = body.line_items.map((item) => {
        const itemName = item.name || item.description || "Room Booking";
        const itemObj = {
          line_item_id: item.line_item_id || item.id,
          name: itemName,
          description: item.description || itemName,
          quantity: parseFloat(item.quantity) || 1,
          rate: parseFloat(item.rate) || 0,
          custom_fields: item.custom_fields || [],
        };
        if (item.account_id || purchaseAccountId) {
          itemObj.account_id = item.account_id || purchaseAccountId;
        }
        return itemObj;
      });
    }

    const result = await apiRequest("PUT", `/purchaseorders/${purchaseorder_id}`, payload);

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
