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

    if (!body.vendor_id && !body.vendor_name) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: true, message: "Vendor ID or Vendor Name is required" }),
      };
    }

    let vendorId = body.vendor_id;

    if (!vendorId && body.vendor_name) {
      const searchRes = await apiRequest("GET", `/contacts?contact_name=${encodeURIComponent(body.vendor_name)}`);
      if (searchRes.status === 200 && searchRes.data && searchRes.data.contacts && searchRes.data.contacts.length > 0) {
        vendorId = searchRes.data.contacts[0].contact_id;
      } else {
        const createVendor = await apiRequest("POST", "/contacts", {
          contact_name: body.vendor_name,
          contact_type: "vendor",
        });
        if (createVendor.status === 201 && createVendor.data && createVendor.data.contact) {
          vendorId = createVendor.data.contact.contact_id;
        } else {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: true, message: "Failed to locate or create vendor contact", details: createVendor.data }),
          };
        }
      }
    }

    const purchaseAccountId = await getPurchaseAccountId();

    const lineItems = (body.line_items || []).map((item) => {
      const itemName = item.name || item.description || "Room Booking";
      const itemObj = {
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

    if (lineItems.length === 0) {
      const fallbackItem = {
        name: "Room Booking",
        description: body.notes || "Room Booking Purchase Order",
        quantity: 1,
        rate: parseFloat(body.total) || 0,
      };
      if (purchaseAccountId) fallbackItem.account_id = purchaseAccountId;
      lineItems.push(fallbackItem);
    }

    const payload = {
      vendor_id: vendorId,
      date: body.date || new Date().toISOString().split("T")[0],
      delivery_date: body.delivery_date || "",
      reference_number: body.reference_number || body.job_number || "",
      notes: body.notes || "",
      send: body.send !== false,
      ignore_digital_signature: true,
      line_items: lineItems,
    };

    const result = await apiRequest("POST", "/purchaseorders", payload);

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
