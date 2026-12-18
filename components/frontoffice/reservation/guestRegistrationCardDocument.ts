import jsPDF from "jspdf";
import type { ReservationBooking } from "@/app/data/types";
import { displayBookingNo } from "@/lib/booking-display";
import {
  hotelFromProperty,
  type ReservationConfirmationHotel,
} from "./reservationConfirmationDocument";

export { hotelFromProperty };
export type { ReservationConfirmationHotel };

function display(value: string | number | undefined | null): string {
  if (value === undefined || value === null || String(value).trim() === "") return "";
  return String(value).trim();
}

function valOrBlank(value: string | number | undefined | null): string {
  const v = display(value);
  return v || "";
}

function formatInr(amount: number | undefined): string {
  if (amount === undefined || Number.isNaN(amount)) return "";
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso.slice(0, 10));
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatDateTime(dateIso: string | undefined, time: string): string {
  const d = formatDate(dateIso);
  if (!d) return "";
  return `${d} ${time}`;
}

function nightsOf(booking: ReservationBooking): number {
  if (booking.nights && booking.nights > 0) return booking.nights;
  const a = new Date(`${booking.checkIn.slice(0, 10)}T00:00:00`).getTime();
  const c = new Date(`${booking.checkOut.slice(0, 10)}T00:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(c)) return 1;
  return Math.max(1, Math.round((c - a) / 86_400_000));
}

export type RegistrationField = { label: string; value: string };

export function buildRegistrationCardSections(
  booking: ReservationBooking,
  hotel: ReservationConfirmationHotel,
): {
  registrationNo: string;
  guestDetails: RegistrationField[];
  identification: RegistrationField[];
  stayDetails: RegistrationField[];
  payment: RegistrationField[];
} {
  const nights = nightsOf(booking);
  const adults = booking.adults ?? 1;
  const children = booking.children ?? 0;
  const totalGuests = adults + children;
  const roomRate = booking.roomRate ?? (booking.totalAmount ? Math.round(booking.totalAmount / nights) : 0);
  const registrationNo =
    display(booking.guestNo) || `REG-${displayBookingNo(booking).replace(/[^\w-]+/g, "")}`;

  const billTo =
    booking.bookingType === "Company" && booking.companyName
      ? "Company"
      : booking.source?.toLowerCase().includes("agent")
        ? "Travel Agent"
        : "Guest";

  const balanceNote = [
    booking.balance != null && booking.balance > 0
      ? `Balance due ₹${formatInr(booking.balance)}`
      : "Settled / On account",
    booking.bookingType === "Company" ? "Room to company, extras direct" : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    registrationNo,
    guestDetails: [
      { label: "Full Name (as on ID)", value: valOrBlank(booking.guestName) },
      { label: "Gender", value: valOrBlank(booking.gender) },
      { label: "Date of Birth", value: formatDate(booking.dob) },
      { label: "Nationality", value: valOrBlank(booking.nationality) || "Indian" },
      { label: "Occupation", value: "" },
      { label: "Mobile", value: valOrBlank(booking.phone) },
      { label: "Email", value: valOrBlank(booking.email) },
      {
        label: "Permanent Address",
        value: valOrBlank(booking.address),
      },
      { label: "City", value: valOrBlank(booking.city) },
      { label: "State / Province", value: valOrBlank(booking.state) },
      { label: "Country", value: valOrBlank(booking.country) },
      { label: "Company / Organisation", value: valOrBlank(booking.companyName) },
      { label: "GSTIN / Tax ID (if applicable)", value: "" },
    ],
    identification: [
      { label: "ID Type (Passport / National ID / Driving Licence / Other)", value: valOrBlank(booking.idProofType) },
      { label: "ID Number", value: valOrBlank(booking.idNumber) },
      { label: "Date of Issue", value: "" },
      { label: "Place of Issue", value: "" },
      { label: "Date of Expiry", value: "" },
      { label: "Visa Number (foreign nationals)", value: "" },
      { label: "Visa Expiry", value: "" },
    ],
    stayDetails: [
      { label: "Booking / Reservation No.", value: displayBookingNo(booking) },
      {
        label: "Arrival Date & Time",
        value: formatDateTime(booking.checkIn, hotel.checkInTime),
      },
      {
        label: "Expected Departure Date & Time",
        value: formatDateTime(booking.checkOut, hotel.checkOutTime),
      },
      { label: "No. of Nights", value: String(nights) },
      { label: "No. of Adults", value: String(adults) },
      { label: "No. of Children", value: String(children) },
      { label: "Total Guests", value: String(totalGuests) },
      { label: "Arrived From", value: "" },
      { label: "Next Destination", value: "" },
      { label: "Purpose of Visit (Business / Leisure / Conference / Other)", value: "" },
      { label: "Room No.", value: valOrBlank(booking.roomNo) || "TBA" },
      { label: "Room Type", value: valOrBlank(booking.roomType) },
      { label: "Room Rate per Night", value: roomRate ? formatInr(roomRate) : "" },
      { label: "Meal Plan", value: valOrBlank(booking.mealPlan) },
      {
        label: "Advance Paid",
        value: booking.advancePaid ? formatInr(booking.advancePaid) : "",
      },
      { label: "Balance / Billing Arrangement", value: balanceNote },
    ],
    payment: [
      { label: "Payment Mode", value: valOrBlank(booking.paymentMode) },
      { label: "Card Type", value: "" },
      { label: "Card Number (last 4 digits only)", value: "" },
      { label: "Expiry", value: "" },
      { label: "Bill To", value: billTo },
      { label: "Company / Agent Name", value: valOrBlank(booking.companyName) || valOrBlank(booking.source) },
      {
        label: "Billing Address",
        value: [booking.address, booking.city, booking.state, booking.country, booking.pincode]
          .map((p) => valOrBlank(p))
          .filter(Boolean)
          .join(", "),
      },
    ],
  };
}

function writeSectionTitle(doc: jsPDF, title: string, x: number, y: number): number {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text(title, x, y);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.line(x, y + 1.5, 196, y + 1.5);
  return y + 7;
}

function writeField(
  doc: jsPDF,
  field: RegistrationField,
  x: number,
  y: number,
  width: number,
): number {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(30, 30, 30);
  const labelLines = doc.splitTextToSize(field.label, width);
  doc.text(labelLines, x, y);
  const lineY = y + labelLines.length * 3.6 + 1;
  doc.setDrawColor(120, 120, 120);
  doc.setLineWidth(0.2);
  doc.line(x, lineY, x + width, lineY);
  if (field.value) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(0, 0, 0);
    const valueLines = doc.splitTextToSize(field.value, width - 2);
    doc.text(valueLines, x + 0.5, lineY - 0.8);
  }
  return lineY + 5;
}

function writeFieldsTwoCol(
  doc: jsPDF,
  fields: RegistrationField[],
  startY: number,
  leftX: number,
  rightX: number,
  colW: number,
): number {
  let y = startY;
  let i = 0;
  while (i < fields.length) {
    if (y > 270) {
      doc.addPage();
      y = 18;
    }
    const left = fields[i];
    const right = fields[i + 1];
    const leftEnd = writeField(doc, left, leftX, y, colW);
    const rightEnd = right ? writeField(doc, right, rightX, y, colW) : leftEnd;
    y = Math.max(leftEnd, rightEnd);
    i += 2;
  }
  return y;
}

function writeFieldsFull(
  doc: jsPDF,
  fields: RegistrationField[],
  startY: number,
  x: number,
  width: number,
): number {
  let y = startY;
  for (const field of fields) {
    if (y > 270) {
      doc.addPage();
      y = 18;
    }
    y = writeField(doc, field, x, y, width);
  }
  return y;
}

export function generateGuestRegistrationCardPdf(
  booking: ReservationBooking,
  hotel: ReservationConfirmationHotel,
): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const left = 14;
  const right = 196;
  const fullW = right - left;
  const colW = (fullW - 6) / 2;
  const rightCol = left + colW + 6;

  const sections = buildRegistrationCardSections(booking, hotel);
  const today = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  let y = 16;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("HOTEL GUEST REGISTRATION CARD", 105, y, { align: "center" });
  y += 10;

  doc.setFontSize(9);
  doc.text(`Hotel Name: ${hotel.name}`, left, y);
  doc.text(`Registration No.: ${sections.registrationNo}`, right, y, { align: "right" });
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.text(`Hotel Address: ${hotel.address}`, left, y);
  doc.text(`Date: ${today}`, right, y, { align: "right" });
  y += 8;

  y = writeSectionTitle(doc, "1. GUEST DETAILS", left, y);
  y = writeFieldsTwoCol(doc, sections.guestDetails, y, left, rightCol, colW);

  y += 2;
  y = writeSectionTitle(doc, "2. IDENTIFICATION", left, y);
  y = writeFieldsFull(doc, sections.identification, y, left, fullW);

  y += 2;
  y = writeSectionTitle(doc, "3. STAY DETAILS", left, y);
  y = writeFieldsTwoCol(doc, sections.stayDetails, y, left, rightCol, colW);

  y += 2;
  if (y > 230) {
    doc.addPage();
    y = 18;
  }
  y = writeSectionTitle(doc, "4. PAYMENT", left, y);
  y = writeFieldsFull(doc, sections.payment, y, left, fullW);

  y += 4;
  if (y > 248) {
    doc.addPage();
    y = 18;
  }
  y = writeSectionTitle(doc, "5. DECLARATION", left, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(40, 40, 40);
  const declaration =
    "I confirm that the information provided is correct. I agree to the hotel’s tariff, policies, and house rules, including applicable cancellation, smoking, visitor, and payment policies.";
  const declLines = doc.splitTextToSize(declaration, fullW);
  doc.text(declLines, left, y);
  y += declLines.length * 4 + 8;

  doc.setTextColor(0, 0, 0);
  doc.text("Guest Signature", left, y);
  doc.line(left + 28, y + 0.5, left + 85, y + 0.5);
  doc.text("Date", left + 90, y);
  doc.line(left + 98, y + 0.5, left + 130, y + 0.5);

  y += 12;
  doc.text("Front Office Staff Name", left, y);
  doc.line(left + 42, y + 0.5, left + fullW, y + 0.5);
  y += 8;
  doc.text("Staff Signature", left, y);
  doc.line(left + 28, y + 0.5, left + 85, y + 0.5);
  doc.text("Date", left + 90, y);
  doc.line(left + 98, y + 0.5, left + 130, y + 0.5);

  return doc;
}

export function downloadGuestRegistrationCardPdf(
  booking: ReservationBooking,
  hotel: ReservationConfirmationHotel,
): boolean {
  if (typeof window === "undefined") return false;
  try {
    const doc = generateGuestRegistrationCardPdf(booking, hotel);
    const safeName = `Registration_${displayBookingNo(booking).replace(/[^\w-]+/g, "_")}`;
    doc.save(`${safeName}.pdf`);
    return true;
  } catch (err) {
    console.error("Failed to download registration card PDF:", err);
    return false;
  }
}