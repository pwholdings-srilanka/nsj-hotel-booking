const { apiRequest, getPurchaseAccountId } = require("./zohoAuth");

function formatDate(dStr) {
  if (!dStr) return new Date().toISOString().split("T")[0];
  try {
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return dStr;
    return d.toISOString().split("T")[0];
  } catch (_) {
    return dStr;
  }
}

function formatDateDisplay(dStr) {
  if (!dStr) return "N/A";
  try {
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return dStr;
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch (_) {
    return dStr;
  }
}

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
    const selectedRows = body.selectedRows || body.rows || [];

    if (!Array.isArray(selectedRows) || selectedRows.length === 0) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: true, message: "No hotel booking rows selected for bulk PO generation" }),
      };
    }

    const hotelList = [];
    selectedRows.forEach((row) => {
      const hName = (row.Hotel_Name || row.hotel_name || row.Hotels1 || "").trim();
      if (hName && !hotelList.includes(hName)) {
        hotelList.push(hName);
      }
    });

    if (hotelList.length === 0) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: true, message: "No valid hotel names found in selected rows" }),
      };
    }

    const results = [];

    for (const uniqueHotel of hotelList) {
      let currentVendorID = "";
      let hotelEmail = "";

      const searchResponse = await apiRequest("GET", `/contacts?contact_name=${encodeURIComponent(uniqueHotel)}`);
      if (
        searchResponse.status === 200 &&
        searchResponse.data &&
        searchResponse.data.contacts &&
        searchResponse.data.contacts.length > 0
      ) {
        const vendorInfo = searchResponse.data.contacts[0];
        currentVendorID = vendorInfo.contact_id;
        hotelEmail = vendorInfo.email || "";
      } else {
        const vendorMap = {
          contact_name: uniqueHotel,
          contact_type: "vendor",
        };
        const createVendorResponse = await apiRequest("POST", "/contacts", vendorMap);
        if (
          createVendorResponse.status === 201 &&
          createVendorResponse.data &&
          createVendorResponse.data.contact
        ) {
          currentVendorID = createVendorResponse.data.contact.contact_id;
          hotelEmail = createVendorResponse.data.contact.email || "";
        }
      }

      if (!currentVendorID) {
        results.push({
          hotel_name: uniqueHotel,
          success: false,
          message: "Failed to locate or create vendor in Zoho Books",
        });
        continue;
      }

      const hotelRows = selectedRows.filter((r) => {
        const hName = (r.Hotel_Name || r.hotel_name || r.Hotels1 || "").trim();
        return hName === uniqueHotel;
      });

      // Server-side validation: block PO generation if room count does not match Pax or room category is missing for priced rooms
      const validationErrors = [];
      for (const row of hotelRows) {
        const pax = parseInt(row.Pax || row.pax || 0, 10);
        const sRooms = parseInt(row.Single_No_Rooms || row.single_no_rooms || 0, 10);
        const dRooms = parseInt(row.Double_Twin_No_Rooms || row.double_twin_no_rooms || 0, 10);
        const tRooms = parseInt(row.Triple_No_Rooms || row.triple_no_rooms || 0, 10);
        const seats = (sRooms * 1) + (dRooms * 2) + (tRooms * 3);
        if (pax > 0 && seats !== pax) {
          validationErrors.push(`Job ${row.Job_Number || ""}: Room seats (${seats}) do not match Pax (${pax}).`);
        }
        const hasRate = (parseFloat(row.Single_Rate || 0) > 0) || (parseFloat(row.Double_Twin_Rate || 0) > 0) || (parseFloat(row.Triple_Rate || 0) > 0);
        if (hasRate && !(row.Room_Category || row.room_category || "").trim()) {
          validationErrors.push(`Job ${row.Job_Number || ""}: Room Category is required when rates are entered.`);
        }
      }

      if (validationErrors.length > 0) {
        results.push({
          hotel_name: uniqueHotel,
          success: false,
          message: "Validation failed: " + validationErrors.join(" "),
        });
        continue;
      }

      const firstRow = hotelRows[0];
      const confirmedDateDisplay = formatDateDisplay(firstRow.Confirmed_Date || new Date().toISOString().split("T")[0]);
      const checkInDisplay = formatDateDisplay(firstRow.From_Date || firstRow.from_date || firstRow.Check_in);
      const checkOutDisplay = formatDateDisplay(firstRow.To_Date || firstRow.to_date || firstRow.Check_out);
      const poData = {
        date: formatDate(firstRow.From_Date || firstRow.from_date || firstRow.Check_in),
        vendor_id: currentVendorID,
        send: true,
        ignore_digital_signature: true,
        reference_number: firstRow.Job_Number || firstRow.job_number || "",
        terms: String(firstRow.Remark || firstRow.Departure_Mismatch_Comment || "").toUpperCase(),
        notes: [
          `Name of Guest: ${(firstRow.Customer_Name || "").toUpperCase()}`,
          `Job Market: ${(firstRow.Job_Market || "N/A").toUpperCase()} | Agent: ${(firstRow.Agent_Name || "N/A").toUpperCase()}`,
          `Check In: ${checkInDisplay} | Check Out: ${checkOutDisplay} | Nights: ${firstRow.No_Of_Nights || 1}`,
          `Pax: ${firstRow.Pax || "N/A"} | Guide: ${(firstRow.Tour_Guide || "N/A").toUpperCase()} | Vehicle: ${(firstRow.Vehicle_Type || "CAR").toUpperCase()} x${firstRow.Vehicle_Count || 1}`,
          `Confirmed by: ${(firstRow.Confirmed_by_whom || "").toUpperCase()} | Confirmed to: ${(firstRow.Confirmed_to_whom || "").toUpperCase()} | Confirmed Date: ${confirmedDateDisplay}`,
        ].join("\n"),
        custom_fields: [
          { api_name: "cf_job_market", value: String(firstRow.Job_Market || "UK").toUpperCase() },
          { api_name: "cf_guest_name", value: String(firstRow.Customer_Name || "").toUpperCase() },
          { api_name: "cf_check_in_date", value: checkInDisplay },
          { api_name: "cf_check_out_date", value: checkOutDisplay },
          { api_name: "cf_nights", value: String(firstRow.No_Of_Nights || 1) },
          { api_name: "cf_pax_count", value: String(firstRow.Pax || 2) },
          { api_name: "cf_adults", value: String(firstRow.Adults ?? firstRow.Pax ?? 2) },
          { api_name: "cf_children", value: String(firstRow.Children ?? 0) },
          { api_name: "cf_guide_meal", value: Number(firstRow.Guide_Accom || 0) > 0 ? String(firstRow.Meal_Plan || "HB").toUpperCase() : "N/A" },
          { api_name: "cf_guide_room", value: Number(firstRow.Guide_Accom || 0).toFixed(2) },
          { api_name: "cf_rates_confirmed_by", value: String(firstRow.Confirmed_by_whom || "SYSTEM USER").toUpperCase() },
          { api_name: "cf_rates_confirmed_to", value: String(firstRow.Confirmed_to_whom || "RESERVATIONS DESK").toUpperCase() },
          { api_name: "cf_room_confirmed_by", value: String(firstRow.Confirmed_by_whom || "SYSTEM USER").toUpperCase() },
          { api_name: "cf_room_confirmed_to", value: String(firstRow.Confirmed_to_whom || "RESERVATIONS DESK").toUpperCase() },
          { api_name: "cf_confirmed_date", value: confirmedDateDisplay },
          { api_name: "cf_all_charges_to_next_step_journey_pvt_ltd_as_booked_above", value: true },
        ],
        line_items: [],
      };

      const itemList = [];

      const purchaseAccountId = await getPurchaseAccountId();

      for (const row of hotelRows) {
        let nights = parseInt(row.No_Of_Nights || row.no_of_nights || 1, 10);
        if (isNaN(nights) || nights <= 0) nights = 1;

        const checkInStr = formatDateDisplay(row.From_Date || row.from_date || row.Check_in);
        const checkOutStr = formatDateDisplay(row.To_Date || row.to_date || row.Check_out);
        const mealPlanStr = (row.Meal_Plan || row.meal_plan || "N/A").toUpperCase();
        const roomCatStr = (row.Room_Category || row.room_category || "STANDARD").toUpperCase();

        const singleRooms = parseInt(row.Single_No_Rooms || row.single_no_rooms || 0, 10);
        const singleRate = parseFloat(row.Single_Rate || row.single_rate || 0);
        if (singleRooms > 0) {
          const itemObj = {
            name: `${singleRooms} SGL ROOM (${roomCatStr}) @ ${singleRate} USD`,
            description: `${singleRooms} SGL room @ ${singleRate} USD | Category: ${roomCatStr} | Check-in: ${checkInStr} to ${checkOutStr} (${singleRooms} Rooms x ${nights} Nights) | Meal Plan: ${mealPlanStr}`,
            quantity: singleRooms * nights,
            rate: singleRate,
            custom_fields: [
              { api_name: "cf_meal_plan", value: mealPlanStr },
              { api_name: "cf_room_category", value: roomCatStr },
            ],
          };
          if (purchaseAccountId) itemObj.account_id = purchaseAccountId;
          itemList.push(itemObj);
        }

        const doubleRooms = parseInt(row.Double_Twin_No_Rooms || row.double_twin_no_rooms || 0, 10);
        const doubleRate = parseFloat(row.Double_Twin_Rate || row.double_twin_rate || 0);
        if (doubleRooms > 0) {
          const itemObj = {
            name: `${doubleRooms} DBL ROOM (${roomCatStr}) @ ${doubleRate} USD`,
            description: `${doubleRooms} DBL room @ ${doubleRate} USD | Category: ${roomCatStr} | Check-in: ${checkInStr} to ${checkOutStr} (${doubleRooms} Rooms x ${nights} Nights) | Meal Plan: ${mealPlanStr}`,
            quantity: doubleRooms * nights,
            rate: doubleRate,
            custom_fields: [
              { api_name: "cf_meal_plan", value: mealPlanStr },
              { api_name: "cf_room_category", value: roomCatStr },
            ],
          };
          if (purchaseAccountId) itemObj.account_id = purchaseAccountId;
          itemList.push(itemObj);
        }

        const tripleRooms = parseInt(row.Triple_No_Rooms || row.triple_no_rooms || 0, 10);
        const tripleRate = parseFloat(row.Triple_Rate || row.triple_rate || 0);
        if (tripleRooms > 0) {
          const itemObj = {
            name: `${tripleRooms} TRP ROOM (${roomCatStr}) @ ${tripleRate} USD`,
            description: `${tripleRooms} TRP room @ ${tripleRate} USD | Category: ${roomCatStr} | Check-in: ${checkInStr} to ${checkOutStr} (${tripleRooms} Rooms x ${nights} Nights) | Meal Plan: ${mealPlanStr}`,
            quantity: tripleRooms * nights,
            rate: tripleRate,
            custom_fields: [
              { api_name: "cf_meal_plan", value: mealPlanStr },
              { api_name: "cf_room_category", value: roomCatStr },
            ],
          };
          if (purchaseAccountId) itemObj.account_id = purchaseAccountId;
          itemList.push(itemObj);
        }

        const guideAccom = parseFloat(row.Guide_Accom || row.guide_accom || 0);
        if (guideAccom > 0) {
          const itemObj = {
            name: "GUIDE ACCOMMODATION",
            description: `Guide Accommodation | Check-in: ${checkInStr} to ${checkOutStr} (1 Room x ${nights} Nights)`,
            quantity: 1 * nights,
            rate: guideAccom,
          };
          if (purchaseAccountId) itemObj.account_id = purchaseAccountId;
          itemList.push(itemObj);
        }
      }

      poData.line_items = itemList;

      const poResponse = await apiRequest("POST", "/purchaseorders", poData);

      if (
        (poResponse.status === 200 || poResponse.status === 201) &&
        poResponse.data &&
        poResponse.data.purchaseorder
      ) {
        const poDetails = poResponse.data.purchaseorder;
        const poID = poDetails.purchaseorder_id;
        const poNumber = poDetails.purchaseorder_number;
        const jobNumber = firstRow.Job_Number || firstRow.job_number || "";

        let emailStatus = "Not attempted (No email registered)";

        if (hotelEmail && hotelEmail.includes("@")) {
          const mailPayload = {
            to_mail_ids: [hotelEmail],
            subject: `Purchase Order ${poNumber} | ${uniqueHotel} | Job Number: ${jobNumber}`,
            body: `Dear Reservation Team,<br><br>Please find the attached Purchase Order <b>${poNumber}</b> generated for the room booking under Job Number: <b>${jobNumber}</b>.<br><br>Kindly confirm the availability and secure the reservation.<br><br>Thank you,<br><b>P W Holdings</b>`,
          };
          const emailResponse = await apiRequest("POST", `/purchaseorders/${poID}/email`, mailPayload);
          if (emailResponse.status === 200) {
            emailStatus = `Sent successfully to ${hotelEmail}`;
          } else {
            emailStatus = `Email failed: ${JSON.stringify(emailResponse.data)}`;
          }
        }

        results.push({
          hotel_name: uniqueHotel,
          success: true,
          purchaseorder_id: poID,
          purchaseorder_number: poNumber,
          total: poDetails.total,
          vendor_email: hotelEmail,
          email_status: emailStatus,
        });
      } else {
        results.push({
          hotel_name: uniqueHotel,
          success: false,
          message: "Books PO creation failed",
          details: poResponse.data,
        });
      }
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ success: true, results }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: true, message: err.message }),
    };
  }
};
