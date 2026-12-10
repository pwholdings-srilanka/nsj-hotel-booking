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
    const body = JSON.parse(event.body || "{}");
    const purchaseorder_id = body.purchaseorder_id || body.id;

    if (!purchaseorder_id) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: true, message: "purchaseorder_id is required" }),
      };
    }

    if (!body.to_email) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: true, message: "Recipient email (to_email) is required" }),
      };
    }

    const emailPayload = {
      to_mail_ids: Array.isArray(body.to_email) ? body.to_email : [body.to_email],
      subject: body.subject || `Purchase Order ${body.po_number || ''}`,
      body: body.body || `Dear Reservation Team,<br><br>Please find attached the Purchase Order <b>${body.po_number || ''}</b>.<br><br>Thank you,<br><b>P W Holdings</b>`,
    };

    const result = await apiRequest("POST", `/purchaseorders/${purchaseorder_id}/email`, emailPayload);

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
