import jsPDF from "jspdf";
import type { ReservationBooking } from "@/app/data/types";
import { displayBookingNo } from "@/lib/booking-display";
import type { PropertySession } from "@/lib/property";

export interface ReservationConfirmationHotel {
  name: string;
  legalName?: string;
  address: string;
  phone: string;
  email: string;
  gstin?: string;
  checkInTime: string;
  checkOutTime: string;
  signatoryName?: string;
  signatoryTitle?: string;
}

export const DEFAULT_CONFIRMATION_HOTEL: ReservationConfirmationHotel = {
  name: "IMPACT PMS Hotel",
  legalName: "IMPACT Hospitality Pvt. Ltd.",
  address: "India",
  phone: "—",
  email: "bookings@impactpms.com",
  gstin: "",
  checkInTime: "14:00",
  checkOutTime: "11:00",
  signatoryName: "Reservations Team",
  signatoryTitle: "Reservations Department",
};

export function hotelFromProperty(property: PropertySession | null | undefined): ReservationConfirmationHotel {
  if (!property) return { ...DEFAULT_CONFIRMATION_HOTEL };
  return {
    ...DEFAULT_CONFIRMATION_HOTEL,
    name: property.name,
    address: property.city ? `${property.city}, India` : DEFAULT_CONFIRMATION_HOTEL.address,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function display(value: string | number | undefined | null): string {
  if (value === undefined || value === null || String(value).trim() === "") return "";
  return String(value);
}

function formatInr(amount: number | undefined): string {
  if (amount === undefined || Number.isNaN(amount)) return "—";
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDateTime(dateIso: string | undefined, time: string): string {
  if (!dateIso) return "—";
  const day = dateIso.slice(0, 10);
  const d = new Date(`${day}T00:00:00`);
  if (Number.isNaN(d.getTime())) return `${dateIso} ${time}`;
  const label = d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
  return `${label} ${time}`;
}

function formatBookingDate(iso?: string): string {
  if (!iso) return new Date().toLocaleDateString("en-IN");
  const d = new Date(iso.slice(0, 10));
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function nightsOf(booking: ReservationBooking): number {
  if (booking.nights && booking.nights > 0) return booking.nights;
  const a = new Date(`${booking.checkIn.slice(0, 10)}T00:00:00`).getTime();
  const c = new Date(`${booking.checkOut.slice(0, 10)}T00:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(c)) return 1;
  return Math.max(1, Math.round((c - a) / 86_400_000));
}

export type ConfirmationDetailRow = { label: string; value: string };

export function buildConfirmationDetailRows(
  booking: ReservationBooking,
  hotel: ReservationConfirmationHotel,
): { left: ConfirmationDetailRow[]; right: ConfirmationDetailRow[] } {
  const nights = nightsOf(booking);
  const roomRate = booking.roomRate ?? (booking.totalAmount ? Math.round(booking.totalAmount / nights) : 0);
  const totalRoom = booking.totalAmount ?? roomRate * nights;
  const pax = (booking.adults ?? 1) + (booking.children ?? 0);
  const confirmationNo = displayBookingNo(booking);
  const guestName = (display(booking.guestName) || "Guest").toUpperCase();
  const roomType = display(booking.roomType) || "—";
  const roomNo = display(booking.roomNo);
  const roomLabel = roomNo ? `${roomType} (Room ${roomNo})` : roomType;

  const billing =
    booking.bookingType === "Company" && booking.companyName
      ? "Room to Company · Extras direct"
      : booking.paymentMode
        ? `Guest account · ${booking.paymentMode}`
        : "As per reservation";

  const left: ConfirmationDetailRow[] = [
    { label: "Guest Name", value: guestName },
    { label: "Company Name", value: display(booking.companyName) || "—" },
    {
      label: "Arrival Date & Time",
      value: formatDateTime(booking.checkIn, hotel.checkInTime),
    },
    { label: "Room Type", value: roomLabel },
    { label: "Meal Plan", value: display(booking.mealPlan) || "EP" },
    { label: "Room Rate per day", value: formatInr(roomRate) },
    { label: "Total Room Rate", value: formatInr(totalRoom) },
    { label: "No. of Rooms", value: "1" },
    { label: "Total PAX", value: String(pax) },
    {
      label: "Advance Deposit",
      value: booking.advancePaid ? formatInr(booking.advancePaid) : "—",
    },
    { label: "Special Instructions", value: display(booking.specialRequests) || "—" },
  ];

  const right: ConfirmationDetailRow[] = [
    { label: "Guest GST No.", value: "—" },
    { label: "Company GST No.", value: "—" },
    {
      label: "Departure Date & Time",
      value: formatDateTime(booking.checkOut, hotel.checkOutTime),
    },
    { label: "Booking Ref No.", value: confirmationNo },
    {
      label: "Group Code / Name",
      value: display(booking.groupName || booking.groupNo) || "—",
    },
    { label: "Payment Mode", value: display(booking.paymentMode) || display(booking.source) || "—" },
    { label: "Tariff Plan", value: display(booking.tariffPlan) || "—" },
    { label: "Booking Date", value: formatBookingDate(booking.createdAt) },
    { label: "Nights", value: String(nights) },
    { label: "Source", value: display(booking.source) || "—" },
    { label: "Billing Instructions", value: billing },
  ];

  return { left, right };
}

const PACKAGE_INCLUSIONS = [
  "Accommodation as per the meal plan selected on the confirmation.",
  "Applicable taxes extra unless explicitly included in the tariff.",
  "Wi-Fi and standard in-room amenities as per property policy.",
  "Use of common areas as per house rules and local regulations.",
];

const RESERVATION_TERMS = [
  "Check-in and check-out times are as mentioned on this confirmation unless pre-approved in writing.",
  "All guests must present valid photo ID at check-in (Passport/Visa for foreign nationals; government ID for Indian guests).",
  "The hotel reserves the right to pre-authorise payment or collect security deposit at arrival.",
  "Confirmed reservations are held until the property's no-show / release policy applies.",
];

const CANCELLATION_POLICY = [
  "Cancellation charges apply as per the confirmed rate plan and company contract.",
  "No-shows may attract full retention of room charges for the booked period.",
  "Amendments are subject to availability and rate difference, if any.",
];

function detailTableHtml(left: ConfirmationDetailRow[], right: ConfirmationDetailRow[]): string {
  const max = Math.max(left.length, right.length);
  const rows: string[] = [];
  for (let i = 0; i < max; i++) {
    const l = left[i];
    const r = right[i];
    rows.push(`
      <tr>
        <td class="lbl">${l ? escapeHtml(l.label) : ""}</td>
        <td class="val">${l ? escapeHtml(l.value) : ""}</td>
        <td class="lbl">${r ? escapeHtml(r.label) : ""}</td>
        <td class="val">${r ? escapeHtml(r.value) : ""}</td>
      </tr>`);
  }
  return rows.join("");
}

function bulletList(items: string[]): string {
  return `<ul class="bullets">${items.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>`;
}

export function buildReservationConfirmationHtml(
  booking: ReservationBooking,
  hotel: ReservationConfirmationHotel = DEFAULT_CONFIRMATION_HOTEL,
): string {
  const confirmationNo = displayBookingNo(booking);
  const guestName = display(booking.guestName) || "Guest";
  const { left, right } = buildConfirmationDetailRows(booking, hotel);
  const legal = hotel.legalName ? `${hotel.name}, ${hotel.legalName}` : hotel.name;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Reservation Confirmation ${escapeHtml(confirmationNo)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 11px;
      color: #111;
      line-height: 1.45;
    }
    .sheet { max-width: 210mm; margin: 0 auto; }
    .top { display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid #111; padding-bottom: 10px; }
    .brand h1 { margin: 0; font-size: 18px; text-transform: uppercase; letter-spacing: 0.04em; }
    .brand .sub { margin-top: 4px; font-size: 10px; color: #333; max-width: 280px; }
    .contact { text-align: right; font-size: 10px; color: #333; }
    .title { text-align: center; margin: 14px 0 4px; }
    .title h2 { margin: 0; font-size: 16px; letter-spacing: 0.06em; }
    .title p { margin: 4px 0 0; font-size: 11px; font-weight: 700; }
    .greeting { margin: 12px 0; font-size: 11px; }
    table.details { width: 100%; border-collapse: collapse; font-size: 10px; }
    table.details td { border: 1px solid #999; padding: 5px 6px; vertical-align: top; }
    table.details td.lbl { width: 18%; font-weight: 700; background: #f5f5f5; }
    table.details td.val { width: 32%; }
    .section { margin-top: 12px; }
    .section h3 { margin: 0 0 4px; font-size: 11px; text-transform: uppercase; }
    .bullets { margin: 0; padding-left: 18px; font-size: 9.5px; }
    .closing {
      margin-top: 16px;
      border: 1px solid #ccc;
      padding: 10px;
      font-size: 10px;
      background: #fafafa;
    }
    .sign { margin-top: 20px; font-size: 10px; }
    .footer { margin-top: 14px; text-align: right; font-size: 9px; color: #666; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div class="brand">
        <h1>${escapeHtml(hotel.name)}</h1>
        <div class="sub">${escapeHtml(legal)}<br/>${escapeHtml(hotel.address)}</div>
      </div>
      <div class="contact">
        T: ${escapeHtml(hotel.phone)}<br/>
        E: ${escapeHtml(hotel.email)}
        ${hotel.gstin ? `<br/>GSTIN: ${escapeHtml(hotel.gstin)}` : ""}
      </div>
    </div>

    <div class="title">
      <h2>RESERVATION CONFIRMATION</h2>
      <p>Confirmation No. ${escapeHtml(confirmationNo)}</p>
    </div>

    <p class="greeting">
      Dear <strong>${escapeHtml(guestName.toUpperCase())}</strong>,<br/>
      Greetings from ${escapeHtml(hotel.name)}. We are pleased to inform you that your reservation has been confirmed.
      Please find the details below. Kindly quote your confirmation number for any correspondence.
    </p>

    <table class="details">${detailTableHtml(left, right)}</table>

    <div class="section">
      <h3>Package Inclusions</h3>
      ${bulletList(PACKAGE_INCLUSIONS)}
    </div>
    <div class="section">
      <h3>Reservation Terms &amp; Conditions</h3>
      ${bulletList(RESERVATION_TERMS)}
    </div>
    <div class="section">
      <h3>Cancellation Policy</h3>
      ${bulletList(CANCELLATION_POLICY)}
    </div>

    <div class="closing">
      We look forward to welcoming you. Please carry this confirmation and a valid photo ID at check-in.
      For assistance, contact ${escapeHtml(hotel.email)} or ${escapeHtml(hotel.phone)}.
    </div>

    <div class="sign">
      Best Regards,<br/>
      <strong>${escapeHtml(hotel.signatoryName ?? "Reservations Team")}</strong><br/>
      ${escapeHtml(hotel.signatoryTitle ?? "Reservations Department")}<br/>
      ${escapeHtml(hotel.name)}
    </div>

    <div class="footer">Generated by IMPACT PMS · ${escapeHtml(new Date().toLocaleString("en-IN"))}</div>
  </div>
</body>
</html>`;
}

function pdfWriteBullets(
  doc: jsPDF,
  items: string[],
  x: number,
  y: number,
  maxWidth: number,
  fontSize = 8,
): number {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(fontSize);
  doc.setTextColor(40, 40, 40);
  let curY = y;
  for (const item of items) {
    const lines = doc.splitTextToSize(`• ${item}`, maxWidth);
    for (const line of lines) {
      if (curY > 285) {
        doc.addPage();
        curY = 18;
      }
      doc.text(line, x, curY);
      curY += 4.2;
    }
    curY += 1;
  }
  return curY;
}

export function generateReservationConfirmationPdf(
  booking: ReservationBooking,
  hotel: ReservationConfirmationHotel = DEFAULT_CONFIRMATION_HOTEL,
): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const leftMargin = 14;
  const rightMargin = 196;
  const contentWidth = rightMargin - leftMargin;
  const confirmationNo = displayBookingNo(booking);
  const guestName = display(booking.guestName) || "Guest";
  const { left, right } = buildConfirmationDetailRows(booking, hotel);
  const legal = hotel.legalName ? `${hotel.name}, ${hotel.legalName}` : hotel.name;

  let y = 16;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(hotel.name.toUpperCase(), leftMargin, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  doc.text(legal, leftMargin, y + 5);
  doc.text(hotel.address, leftMargin, y + 9);
  doc.text(`T: ${hotel.phone}  ·  E: ${hotel.email}`, rightMargin, y, { align: "right" });
  if (hotel.gstin) {
    doc.text(`GSTIN: ${hotel.gstin}`, rightMargin, y + 4, { align: "right" });
  }

  y += 16;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(leftMargin, y, rightMargin, y);

  y += 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text("RESERVATION CONFIRMATION", 105, y, { align: "center" });
  y += 6;
  doc.setFontSize(10);
  doc.text(`Confirmation No. ${confirmationNo}`, 105, y, { align: "center" });

  y += 10;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(30, 30, 30);
  const intro = doc.splitTextToSize(
    `Dear ${guestName.toUpperCase()}, Greetings from ${hotel.name}. We are pleased to confirm your reservation. Please find the details below.`,
    contentWidth,
  );
  doc.text(intro, leftMargin, y);
  y += intro.length * 4.5 + 4;

  const colW = contentWidth / 2;
  const rowH = 7;
  const maxRows = Math.max(left.length, right.length);
  doc.setFontSize(8);

  for (let i = 0; i < maxRows; i++) {
    if (y > 268) {
      doc.addPage();
      y = 18;
    }
    const l = left[i];
    const r = right[i];
    doc.setDrawColor(160, 160, 160);
    doc.setLineWidth(0.1);
    doc.rect(leftMargin, y, colW, rowH);
    doc.rect(leftMargin + colW, y, colW, rowH);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text(l?.label ?? "", leftMargin + 2, y + 4.5);
    doc.text(r?.label ?? "", leftMargin + colW + 2, y + 4.5);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(50, 50, 50);
    const lVal = doc.splitTextToSize(l?.value ?? "", colW / 2 - 4);
    const rVal = doc.splitTextToSize(r?.value ?? "", colW / 2 - 4);
    doc.text(lVal, leftMargin + colW / 2 + 1, y + 4.5);
    doc.text(rVal, leftMargin + colW + colW / 2 + 1, y + 4.5);

    y += rowH;
  }

  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text("PACKAGE INCLUSIONS", leftMargin, y);
  y = pdfWriteBullets(doc, PACKAGE_INCLUSIONS, leftMargin, y + 4, contentWidth);

  y += 2;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("RESERVATION TERMS & CONDITIONS", leftMargin, y);
  y = pdfWriteBullets(doc, RESERVATION_TERMS, leftMargin, y + 4, contentWidth);

  y += 2;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("CANCELLATION POLICY", leftMargin, y);
  y = pdfWriteBullets(doc, CANCELLATION_POLICY, leftMargin, y + 4, contentWidth);

  y += 4;
  if (y > 250) {
    doc.addPage();
    y = 18;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(40, 40, 40);
  const closing = doc.splitTextToSize(
    `We look forward to welcoming you. Please quote confirmation ${confirmationNo} at check-in and carry a valid photo ID.`,
    contentWidth,
  );
  doc.text(closing, leftMargin, y);
  y += closing.length * 4 + 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Best Regards,", leftMargin, y);
  doc.setFont("helvetica", "bold");
  doc.text(hotel.signatoryName ?? "Reservations Team", leftMargin, y + 5);
  doc.setFont("helvetica", "normal");
  doc.text(hotel.signatoryTitle ?? "Reservations Department", leftMargin, y + 9);
  doc.text(hotel.name, leftMargin, y + 13);

  return doc;
}

export function downloadReservationConfirmationPdf(
  booking: ReservationBooking,
  hotel: ReservationConfirmationHotel = DEFAULT_CONFIRMATION_HOTEL,
): boolean {
  if (typeof window === "undefined") return false;
  try {
    const doc = generateReservationConfirmationPdf(booking, hotel);
    const safeName = `Confirmation_${displayBookingNo(booking).replace(/[^\w-]+/g, "_")}`;
    doc.save(`${safeName}.pdf`);
    return true;
  } catch (err) {
    console.error("Failed to download confirmation PDF:", err);
    return false;
  }
}

export function printReservationConfirmation(
  booking: ReservationBooking,
  hotel: ReservationConfirmationHotel = DEFAULT_CONFIRMATION_HOTEL,
): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;

  const iframe = document.createElement("iframe");
  iframe.setAttribute(
    "style",
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden",
  );
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const printWindow = iframe.contentWindow;
  const printDocument = printWindow?.document;
  if (!printWindow || !printDocument) {
    iframe.remove();
    return false;
  }

  printDocument.open();
  printDocument.write(buildReservationConfirmationHtml(booking, hotel));
  printDocument.close();

  const cleanup = () => iframe.remove();
  printWindow.onafterprint = cleanup;
  window.setTimeout(cleanup, 3000);

  const triggerPrint = () => {
    printWindow.focus();
    printWindow.print();
  };

  if (printDocument.readyState === "complete") {
    window.setTimeout(triggerPrint, 100);
  } else {
    printWindow.onload = () => window.setTimeout(triggerPrint, 100);
  }

  return true;
}