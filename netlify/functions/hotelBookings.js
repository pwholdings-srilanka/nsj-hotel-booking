const { apiRequest } = require("./zohoAuth");

const MODULE_API = "cm_hotel_booking_entry";

exports.handler = async function (event) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  try {
    if (event.httpMethod === "POST") {
      const body = JSON.parse(event.body || "{}");
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (rows.length === 0) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: true, message: "rows array is required" }),
        };
      }

      const first = rows[0];
      const jobNum = String(first.Job_Number || "").trim().toUpperCase();
      const arrivalDate = first.From_Date || "";
      const departureDate = rows[rows.length - 1].To_Date || first.To_Date || "";

      const segments = rows.map((r) => ({
        cf_hotel_name: String(r.Hotel_Name || "").toUpperCase(),
        cf_from_date: r.From_Date ? `${r.From_Date} 12:00` : "",
        cf_to_date: r.To_Date ? `${r.To_Date} 12:00` : "",
        cf_nights: String(r.No_Of_Nights || 1),
        cf_meal: String(r.Meal_Plan || "HB").toUpperCase(),
        cf_single: String(r.Single_No_Rooms || 0),
        cf_single_dollars: String(r.Single_Rate || 0),
        cf_double: String(r.Double_Twin_No_Rooms || 0),
        cf_double_dollars: String(r.Double_Twin_Rate || 0),
        cf_triple: String(r.Triple_No_Rooms || 0),
        cf_triple_dollars: String(r.Triple_Rate || 0),
        cf_guide_dollars: String(r.Guide_Accom || 0),
        cf_total_dollars: Number(r.Hotel_Total || 0).toFixed(2),
        cf_grand_total_usd: Number(r.Hotel_Total || 0),
        cf_confirmed_by_whom: String(r.Confirmed_by_whom || "").toUpperCase(),
        cf_confirmed_to_whom: String(r.Confirmed_to_whom || "").toUpperCase(),
        cf_confirmed_date: r.Confirmed_Date || new Date().toISOString().split("T")[0],
      }));

      const payload = {
        record_name: `JOB-${jobNum}`,
        cf_hotel_booking_entry: `JOB-${jobNum}`,
        cf_job_number_auto_generated: jobNum,
        cf_client_name: String(first.Customer_Name || "").toUpperCase(),
        cf_job_market: String(first.Job_Market || "UK").toUpperCase(),
        cf_agent_name: String(first.Agent_Name || "").toUpperCase(),
        cf_pax_count: String(first.Pax || 2),
        cf_tour_guide: String(first.Tour_Guide || "").toUpperCase(),
        cf_arrival_date: arrivalDate,
        cf_departure_date: departureDate,
        cf_cm_hotel_segments_room_alloc: segments,
      };

      const res = await apiRequest("POST", `/${MODULE_API}`, payload);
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
