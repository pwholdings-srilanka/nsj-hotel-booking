const { apiRequest } = require("./zohoAuth");

const MODULE_API = "cm_hotel_booking_entry";

function extractDatePart(val) {
  if (!val) return "";
  const m = String(val).match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : String(val);
}

function mapRecordToGridRows(rec) {
  const jobNum = String(rec.cf_job_number_auto_generated || rec.record_name || "").replace(/^JOB-/, "").toUpperCase();
  const clientName = String(rec.cf_client_name || "").toUpperCase();
  const jobMarket = String(rec.cf_job_market || "UK").toUpperCase();
  const agentName = String(rec.cf_agent_name || "").toUpperCase();
  const pax = parseInt(rec.cf_pax_count || "2", 10) || 2;
  const adults = parseInt(rec.cf_adults || String(pax), 10);
  const children = parseInt(rec.cf_children || "0", 10) || 0;
  const tourGuide = String(rec.cf_tour_guide || "").toUpperCase();
  const vehicleType = String(rec.cf_vehicle_type || "CAR").toUpperCase();
  const vehicleCount = parseInt(rec.cf_vehicle_count || "1", 10) || 1;
  const topRoomCat = String(rec.cf_room_category || "DELUXE").toUpperCase();
  const topRemark = String(rec.cf_hotel_remark || "").toUpperCase();
  const mismatchComment = String(rec.cf_departure_mismatch_comment || "").toUpperCase();
  const recordId = rec.module_record_id;

  const segments = Array.isArray(rec.cf_cm_hotel_segments_room_alloc) ? rec.cf_cm_hotel_segments_room_alloc : [];
  if (segments.length === 0) {
    return [{
      zoho_record_id: recordId,
      Job_Number: jobNum,
      Customer_Name: clientName,
      Job_Market: jobMarket,
      Agent_Name: agentName,
      Pax: pax,
      Adults: adults,
      Children: children,
      Tour_Guide: tourGuide,
      Vehicle_Type: vehicleType,
      Vehicle_Count: vehicleCount,
      Hotel_Name: "",
      From_Date: extractDatePart(rec.cf_arrival_date),
      To_Date: extractDatePart(rec.cf_departure_date),
      Check_in: extractDatePart(rec.cf_arrival_date),
      Check_out: extractDatePart(rec.cf_departure_date),
      No_Of_Nights: 1,
      Meal_Plan: "HB",
      Room_Category: topRoomCat,
      Single_No_Rooms: 0, Single_Rate: 0,
      Double_Twin_No_Rooms: 1, Double_Twin_Rate: 0,
      Triple_No_Rooms: 0, Triple_Rate: 0,
      Guide_Accom: 0, Hotel_Total: 0,
      Confirmed_by_whom: "", Confirmed_to_whom: "",
      Confirmed_Date: "", Remark: topRemark,
      Departure_Mismatch_Comment: mismatchComment
    }];
  }

  return segments.map((seg) => ({
    zoho_record_id: recordId,
    Job_Number: jobNum,
    Customer_Name: clientName,
    Job_Market: jobMarket,
    Agent_Name: agentName,
    Pax: pax,
    Adults: adults,
    Children: children,
    Tour_Guide: tourGuide,
    Vehicle_Type: vehicleType,
    Vehicle_Count: vehicleCount,
    Hotel_Name: String(seg.cf_hotel_name || "").toUpperCase(),
    From_Date: extractDatePart(seg.cf_from_date || rec.cf_arrival_date),
    To_Date: extractDatePart(seg.cf_to_date || rec.cf_departure_date),
    Check_in: extractDatePart(seg.cf_from_date || rec.cf_arrival_date),
    Check_out: extractDatePart(seg.cf_to_date || rec.cf_departure_date),
    No_Of_Nights: parseInt(seg.cf_nights || "1", 10) || 1,
    Meal_Plan: String(seg.cf_meal || "HB").toUpperCase(),
    Room_Category: String(seg.cf_room_category || topRoomCat || "DELUXE").toUpperCase(),
    Single_No_Rooms: parseInt(seg.cf_single || "0", 10) || 0,
    Single_Rate: parseFloat(seg.cf_single_dollars || "0") || 0,
    Double_Twin_No_Rooms: parseInt(seg.cf_double || "0", 10) || 0,
    Double_Twin_Rate: parseFloat(seg.cf_double_dollars || "0") || 0,
    Triple_No_Rooms: parseInt(seg.cf_triple || "0", 10) || 0,
    Triple_Rate: parseFloat(seg.cf_triple_dollars || "0") || 0,
    Guide_Accom: parseFloat(seg.cf_guide_dollars || "0") || 0,
    Hotel_Total: parseFloat(seg.cf_total_dollars || seg.cf_grand_total_usd || "0") || 0,
    Confirmed_by_whom: String(seg.cf_confirmed_by_whom || "").toUpperCase(),
    Confirmed_to_whom: String(seg.cf_confirmed_to_whom || "").toUpperCase(),
    Confirmed_Date: extractDatePart(seg.cf_confirmed_date),
    Remark: String(seg.cf_remark || topRemark || "").toUpperCase(),
    Departure_Mismatch_Comment: mismatchComment
  }));
}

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
      const listRes = await apiRequest("GET", `/${MODULE_API}?per_page=100`);
      const list = (listRes.data && listRes.data.module_records) || [];

      const details = await Promise.all(
        list.slice(0, 50).map(async (item) => {
          try {
            const det = await apiRequest("GET", `/${MODULE_API}/${item.module_record_id}`);
            return (det.data && det.data.module_record) || item;
          } catch (_) {
            return item;
          }
        })
      );

      const rows = [];
      for (const rec of details) {
        rows.push(...mapRecordToGridRows(rec));
      }

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ code: 0, rows }),
      };
    }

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
        cf_adults: String(first.Adults ?? first.Pax ?? 2),
        cf_children: String(first.Children ?? 0),
        cf_tour_guide: String(first.Tour_Guide || "").toUpperCase(),
        cf_vehicle_type: String(first.Vehicle_Type || "CAR").toUpperCase(),
        cf_vehicle_count: String(first.Vehicle_Count || 1),
        cf_room_category: String(first.Room_Category || "DELUXE").toUpperCase(),
        cf_hotel_remark: rows.map((r) => String(r.Remark || "").toUpperCase()).filter(Boolean).join(" | "),
        cf_departure_mismatch_comment: String(first.Departure_Mismatch_Comment || "").toUpperCase(),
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
