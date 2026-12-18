"use client";

import { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BedDouble,
  Building2,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  Pencil,
  User,
  Users,
} from "lucide-react";
import {
  bookingSources as fallbackBookingSources,
  mealPlans,
  paymentModes,
  reservationPaymentModesNeedingExternalRef,
  tariffPlans,
  roomTypes,
} from "@/app/data/frontoffice/constants";
import { currentUser } from "@/app/data";
import type { GuestProfile } from "@/app/data/frontoffice/modules";
import {
  bookingSourceService,
  guestService,
  tariffPlanService,
  reservationService,
  roomService,
  roomTypeService,
} from "@/services/front-office";
import { CompanySearchSelect } from "@/components/frontoffice/CompanySearchSelect";
import { GuestProfileSearchSelect } from "@/components/frontoffice/GuestProfileSearchSelect";
import { GuestExistingProfileSuggestion } from "@/components/frontoffice/GuestExistingProfileSuggestion";
import {
  findGuestByEmail,
  findGuestByMobile,
  guestToFormFields,
  splitGuestName,
} from "@/components/frontoffice/guestFormUtils";
import {
  SearchSelect,
  RoomTypeAvailabilityOption,
  IncludeDirtyRoomsToggle,
} from "@/components/frontoffice/SearchSelect";
import { Button } from "@/components/ui/Button";
import {
  AlertBanner,
  FormField,
  FOPageHeader,
  TextInput,
  formatINR,
} from "@/components/frontoffice/ui";
import { cn } from "@/lib/utils";
import { displayBookingNo } from "@/lib/booking-display";
import { guestProfileHref } from "@/lib/check-in-navigation";
import type { ReservationBooking, ReservationStatus } from "@/app/data/types/frontoffice";
import { normalizeToIso } from "@/lib/reservation-dates";
import {
  filterRoomsForStay,
  isRoomDirtyCard,
  isRoomOfferable,
} from "@/lib/room-availability";
import type { RoomStatusCard } from "@/app/data/frontoffice/modules";
import type { RoomAvailabilityBlock } from "@/services/front-office/rooms";

function nightsBetween(checkIn: string, checkOut: string) {
  if (!checkIn || !checkOut) return 0;
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  const diff = Math.ceil(
    (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
  );
  return diff > 0 ? diff : 0;
}

function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getNextDayString(dateStr: string) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type Step = "guest" | "booking" | "payment" | "done";

const steps: { id: Step; label: string; num: number }[] = [
  { id: "guest", label: "Guest Details", num: 1 },
  { id: "booking", label: "Booking", num: 2 },
  { id: "payment", label: "Payment", num: 3 },
  { id: "done", label: "Confirm", num: 4 },
];

function SectionCard({
  icon: Icon,
  title,
  description,
  action,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

const inputClass = "rounded-xl";

const bookingTypeOptions = [
  { id: "Individual", label: "Individual", hint: "Personal" },
  { id: "Company", label: "Company", hint: "Corporate" },
] as const;

const NON_EDITABLE_STATUSES = new Set(["Cancelled", "No Show"]);

export function NewReservationForm() {
  const searchParams = useSearchParams();
  const todayStr = useMemo(() => getTodayString(), []);

  const editBookingId =
    searchParams.get("bookingId") ?? searchParams.get("booking") ?? "";
  const isEditMode = Boolean(editBookingId);

  const searchParamCheckIn = searchParams.get("checkIn");
  const searchParamCheckOut = searchParams.get("checkOut");

  const initialCheckIn = searchParamCheckIn
    ? searchParamCheckIn < todayStr
      ? todayStr
      : searchParamCheckIn
    : "";

  const initialCheckOut = searchParamCheckOut
    ? searchParamCheckOut < todayStr
      ? initialCheckIn
        ? getNextDayString(initialCheckIn)
        : getNextDayString(todayStr)
      : initialCheckIn && searchParamCheckOut <= initialCheckIn
        ? getNextDayString(initialCheckIn)
        : searchParamCheckOut
    : "";

  const [savedBookingNo, setSavedBookingNo] = useState<string | null>(null);
  const [editLoading, setEditLoading] = useState(isEditMode);
  const [editLoadError, setEditLoadError] = useState<string | null>(null);
  const [editBookingStatus, setEditBookingStatus] = useState<ReservationStatus | null>(null);
  /** Checked-out stays are billed and closed — only guest/booking metadata stays editable. */
  const stayLocked = isEditMode && editBookingStatus === "Checked Out";
  const [roomCards, setRoomCards] = useState<RoomStatusCard[]>([]);
  const [includeDirty, setIncludeDirty] = useState(false);
  const [reservations, setReservations] = useState<ReservationBooking[]>([]);
  const [availabilityBlocks, setAvailabilityBlocks] = useState<RoomAvailabilityBlock[]>([]);
  const [tariffByPlanMap, setTariffByPlanMap] = useState<Record<string, number>>({});
  const [baseRateByRoomMap, setBaseRateByRoomMap] = useState<Record<string, number>>({});
  /** Offerable rooms (vacant / clean, plus dirty when opted in); stay availability is checked separately. */
  const { allRoomNos, roomIdByNo, typeByRoomNo, allRoomsByType } = useMemo(() => {
    const byType: Record<string, string[]> = {};
    const nos: string[] = [];
    const idByNo: Record<string, string> = {};
    const typeByNo: Record<string, string> = {};
    for (const r of roomCards) {
      if (!isRoomOfferable(r, includeDirty)) continue;
      nos.push(r.roomNo);
      if (r.id) idByNo[r.roomNo] = r.id;
      const key = r.type || "Other";
      typeByNo[r.roomNo] = key;
      (byType[key] ??= []).push(r.roomNo);
    }
    const byNumber = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
    for (const key of Object.keys(byType)) byType[key].sort(byNumber);
    return {
      allRoomNos: nos.sort(byNumber),
      roomIdByNo: idByNo,
      typeByRoomNo: typeByNo,
      allRoomsByType: byType,
    };
  }, [roomCards, includeDirty]);
  const dirtyRoomNos = useMemo(
    () => new Set(roomCards.filter(isRoomDirtyCard).map((r) => r.roomNo)),
    [roomCards],
  );
  const [roomTypeOptions, setRoomTypeOptions] = useState<string[]>(() => [
    ...roomTypes,
  ]);
  const [tariffPlanOptions, setTariffPlanOptions] = useState<
    { id: string; label: string; hint?: string; mealPlan?: string }[]
  >(() =>
    tariffPlans.map((p) => ({
      id: p,
      label: p,
      hint: "₹0.00/night",
    })),
  );
  const [sourceOptions, setSourceOptions] = useState<
    { id: string; label: string; hint?: string }[]
  >(() =>
    fallbackBookingSources.map((s) => ({ id: s, label: s })),
  );
  const [guestProfiles, setGuestProfiles] = useState<GuestProfile[]>([]);

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    mobile: "",
    email: "",
    bookingType: "" as "" | "Individual" | "Company",
    companyName: "",
    companyId: "",
    checkIn: initialCheckIn,
    checkOut: initialCheckOut,
    adults: 1,
    children: 0,
    roomType: searchParams.get("roomType") ?? "",
    roomNumber: searchParams.get("room") ?? "",
    tariffPlan: "",
    mealPlan: "",
    source: "",
    advancePaid: 0,
    paymentMode: "",
    externalReference: "",
    // Linked guest fields
    guestId: "",
    nationality: "",
    idProofType: "",
    idNumber: "",
    address: "",
    gender: "",
    dob: "",
    city: "",
    state: "",
    country: "",
    pincode: "",
    preferences: [] as string[],
    notes: "",
    loyaltyPoints: 0,
  });

  // Load existing booking for edit mode
  useEffect(() => {
    if (!editBookingId) return;

    let cancelled = false;
    (async () => {
      setEditLoading(true);
      setEditLoadError(null);
      try {
        const booking = await reservationService.get(editBookingId);
        if (cancelled) return;

        if (NON_EDITABLE_STATUSES.has(booking.status)) {
          setEditLoadError(`This booking is ${booking.status.toLowerCase()} and cannot be edited.`);
          return;
        }

        const { firstName, lastName } = splitGuestName(booking.guestName ?? "");
        setEditBookingStatus(booking.status);
        setSavedBookingNo(displayBookingNo(booking));
        setForm((prev) => ({
          ...prev,
          guestId: booking.guestId,
          firstName,
          lastName,
          mobile: booking.phone ?? "",
          email: booking.email ?? "",
          bookingType:
            booking.bookingType ?? (booking.companyName ? "Company" : "Individual"),
          companyName: booking.companyName ?? "",
          companyId: booking.companyId ?? "",
          checkIn: booking.checkIn?.slice(0, 10) ?? prev.checkIn,
          checkOut: booking.checkOut?.slice(0, 10) ?? prev.checkOut,
          adults: booking.adults ?? 1,
          children: booking.children ?? 0,
          roomType: booking.roomType ?? "",
          roomNumber: booking.roomNo ?? "",
          tariffPlan: booking.tariffPlan ?? "",
          mealPlan: booking.mealPlan ?? "",
          source: booking.sourceId ?? booking.source ?? "",
          advancePaid: booking.advancePaid ?? 0,
          paymentMode: booking.paymentMode ?? "",
          externalReference: booking.externalReference ?? "",
          notes: booking.specialRequests ?? "",
          nationality: booking.nationality ?? "",
          idProofType: booking.idProofType ?? "",
          idNumber: booking.idNumber ?? "",
          address: booking.address ?? "",
          gender: booking.gender ?? "",
          dob: booking.dob ?? "",
          city: booking.city ?? "",
          state: booking.state ?? "",
          country: booking.country ?? "",
          pincode: booking.pincode ?? "",
        }));
        const stayNights = nightsBetween(
          booking.checkIn?.slice(0, 10) ?? "",
          booking.checkOut?.slice(0, 10) ?? "",
        );
        const loadedRate =
          booking.roomRate ??
          (stayNights > 0 && booking.totalAmount
            ? Math.round(booking.totalAmount / stayNights)
            : null);
        setRateOverride(loadedRate != null && loadedRate > 0 ? loadedRate : null);
      } catch (e) {
        if (!cancelled) {
          setEditLoadError(e instanceof Error ? e.message : "Failed to load booking");
        }
      } finally {
        if (!cancelled) setEditLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [editBookingId]);

  // Prefill from Room Availability (or deep links) when query params change
  useEffect(() => {
    if (isEditMode) return;

    const room = searchParams.get("room");
    const roomType = searchParams.get("roomType");
    const checkIn = searchParams.get("checkIn");
    const checkOut = searchParams.get("checkOut");
    if (!room && !roomType && !checkIn && !checkOut) return;

    const today = getTodayString();
    let validCheckIn = checkIn ?? undefined;
    if (validCheckIn && validCheckIn < today) {
      validCheckIn = today;
    }

    let validCheckOut = checkOut ?? undefined;
    if (validCheckOut && validCheckOut < today) {
      validCheckOut = validCheckIn ? getNextDayString(validCheckIn) : getNextDayString(today);
    } else if (validCheckIn && validCheckOut && validCheckOut <= validCheckIn) {
      validCheckOut = getNextDayString(validCheckIn);
    }

    setForm((prev) => ({
      ...prev,
      ...(room ? { roomNumber: room } : {}),
      ...(roomType ? { roomType } : {}),
      ...(validCheckIn ? { checkIn: validCheckIn } : {}),
      ...(validCheckOut ? { checkOut: validCheckOut } : {}),
    }));
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [roomCards, roomTypesData, tariffPlansData, sourcesData, reservationList] =
          await Promise.all([
            roomService.status(),
            roomTypeService.list().catch(() => []),
            tariffPlanService.list().catch(() => []),
            bookingSourceService.list().catch(() => []),
            reservationService.list().catch(() => []),
          ]);
        if (cancelled) return;

        setReservations(reservationList);

        setRoomCards(roomCards);

        const roomRates: Record<string, number> = {};
        const typeNames: string[] = [];
        for (const rt of roomTypesData) {
          if (!rt.name) continue;
          roomRates[rt.name] = rt.baseRate || 0;
          if (rt.status !== "Inactive") typeNames.push(rt.name);
        }
        for (const r of roomCards) {
          const name = String(r.type ?? "").trim();
          if (name && !typeNames.includes(name)) typeNames.push(name);
        }
        typeNames.sort((a, b) => a.localeCompare(b));
        setBaseRateByRoomMap(roomRates);
        if (typeNames.length > 0) setRoomTypeOptions(typeNames);

        const planRates: Record<string, number> = {};
        if (tariffPlansData && tariffPlansData.length > 0) {
          const activePlans = tariffPlansData.filter((rp) => rp.status !== "Inactive");
          const planOptions = activePlans.map((rp) => {
            const planKey = rp.name || rp.code;
            const displayLabel =
              rp.name && rp.code && rp.name !== rp.code
                ? `${rp.name} (${rp.code})`
                : rp.name || rp.code;
            return {
              id: planKey,
              label: displayLabel,
              hint: `${formatINR(rp.baseRate || 0)}/night`,
              mealPlan: rp.mealPlan,
            };
          });
          setTariffPlanOptions(planOptions);

          for (const rp of tariffPlansData) {
            if (rp.code) planRates[rp.code] = rp.baseRate || 0;
            if (rp.name) planRates[rp.name] = rp.baseRate || 0;
            if (rp.code && rp.name) {
              planRates[`${rp.name} (${rp.code})`] = rp.baseRate || 0;
            }
            if (rp.name?.toLowerCase().includes("corporate")) planRates["Corporate"] = rp.baseRate || 0;
            if (rp.name?.toLowerCase().includes("weekend")) planRates["Weekend"] = rp.baseRate || 0;
            if (rp.name?.toLowerCase().includes("long")) planRates["Long Stay"] = rp.baseRate || 0;
          }
        } else {
          planRates["BAR"] = 3500;
          planRates["Corporate"] = 3200;
          planRates["Weekend"] = 4800;
          planRates["Long Stay"] = 3000;
        }
        setTariffByPlanMap(planRates);

        const activeSources = sourcesData.filter((s) => s.status === "Active");
        if (activeSources.length > 0) {
          setSourceOptions(
            activeSources.map((s) => ({
              id: s.id,
              label: s.name,
              hint: s.code,
            })),
          );
        }
      } catch {
        if (!cancelled) {
          setRoomCards([]);
          setReservations([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void guestService
      .list()
      .then((list) => {
        if (!cancelled) setGuestProfiles(list);
      })
      .catch(() => {
        if (!cancelled) setGuestProfiles([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const checkIn = normalizeToIso(form.checkIn);
    const checkOut = normalizeToIso(form.checkOut);
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setAvailabilityBlocks([]);
      return () => {
        cancelled = true;
      };
    }

    void roomService
      .blocks(checkIn, checkOut)
      .then((blocks) => {
        if (!cancelled) setAvailabilityBlocks(blocks);
      })
      .catch(() => {
        if (!cancelled) setAvailabilityBlocks([]);
      });

    return () => {
      cancelled = true;
    };
  }, [form.checkIn, form.checkOut]);

  const [rateOverride, setRateOverride] = useState<number | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [toastVariant, setToastVariant] = useState<"success" | "error">("success");
  const [saving, setSaving] = useState(false);
  const [savedStatus, setSavedStatus] = useState<string | null>(null);

  const nights = useMemo(
    () => nightsBetween(form.checkIn, form.checkOut),
    [form.checkIn, form.checkOut],
  );

  const defaultRoomRate = useMemo(() => {
    if (form.tariffPlan && tariffByPlanMap[form.tariffPlan]) return tariffByPlanMap[form.tariffPlan];
    if (form.roomType && baseRateByRoomMap[form.roomType]) return baseRateByRoomMap[form.roomType];
    return 0;
  }, [form.tariffPlan, form.roomType, tariffByPlanMap, baseRateByRoomMap]);

  const roomRate = rateOverride !== null ? rateOverride : defaultRoomRate;

  const totalAmount = nights * roomRate;
  const pendingAmount = Math.max(0, totalAmount - form.advancePaid);

  const filteredRooms = useMemo(() => {
    // Only available rooms: filter by type when chosen, otherwise all sellable rooms.
    const pool = form.roomType
      ? (allRoomsByType[form.roomType] ?? [])
      : allRoomNos;

    if (!form.checkIn || !form.checkOut) return pool;

    const checkIn = normalizeToIso(form.checkIn);
    const checkOut = normalizeToIso(form.checkOut);
    if (!checkIn || !checkOut || checkOut <= checkIn) return [];

    return filterRoomsForStay(
      pool,
      reservations,
      checkIn,
      checkOut,
      availabilityBlocks,
      isEditMode ? editBookingId : undefined,
    );
  }, [
    form.roomType,
    form.checkIn,
    form.checkOut,
    allRoomsByType,
    allRoomNos,
    reservations,
    availabilityBlocks,
    isEditMode,
    editBookingId,
  ]);

  const availableByType = useMemo(() => {
    const map: Record<string, number> = {};
    const checkIn = normalizeToIso(form.checkIn);
    const checkOut = normalizeToIso(form.checkOut);
    const hasStay =
      Boolean(checkIn) &&
      Boolean(checkOut) &&
      Boolean(checkOut && checkIn && checkOut > checkIn);

    for (const type of roomTypeOptions) {
      const pool = allRoomsByType[type] ?? [];
      if (!hasStay || !checkIn || !checkOut) {
        map[type] = pool.length;
        continue;
      }
      map[type] = filterRoomsForStay(
        pool,
        reservations,
        checkIn,
        checkOut,
        availabilityBlocks,
        isEditMode ? editBookingId : undefined,
      ).length;
    }
    return map;
  }, [
    roomTypeOptions,
    allRoomsByType,
    form.checkIn,
    form.checkOut,
    reservations,
    availabilityBlocks,
    isEditMode,
    editBookingId,
  ]);

  const roomTypeSelectOptions = useMemo(
    () =>
      roomTypeOptions.map((t) => ({
        id: t,
        label: t,
        hint: String(availableByType[t] ?? 0),
      })),
    [roomTypeOptions, availableByType],
  );

  const roomSelectOptions = useMemo(() => {
    const rooms = [...filteredRooms];
    if (form.roomNumber && !rooms.includes(form.roomNumber)) {
      rooms.unshift(form.roomNumber);
    }
    return rooms.map((r) => ({
      id: r,
      label: `Room ${r}`,
      hint:
        [typeByRoomNo[r] || form.roomType, dirtyRoomNos.has(r) ? "Dirty" : ""]
          .filter(Boolean)
          .join(" · ") || undefined,
    }));
  }, [filteredRooms, form.roomNumber, form.roomType, typeByRoomNo, dirtyRoomNos]);

  const roomAvailabilityWarning = useMemo(() => {
    if (form.roomType) {
      const availableCount = availableByType[form.roomType] ?? 0;

      if (form.checkIn && form.checkOut) {
        const checkIn = normalizeToIso(form.checkIn);
        const checkOut = normalizeToIso(form.checkOut);
        if (checkIn && checkOut && checkOut > checkIn) {
          if (form.roomNumber && !filteredRooms.includes(form.roomNumber)) {
            return `Room ${form.roomNumber} is not available for the selected dates. Choose another room or leave blank to save as TBA.`;
          }
          if (filteredRooms.length === 0 || availableCount === 0) {
            return "No room available";
          }
          return null;
        }
      }

      if (availableCount === 0) {
        return "No room available";
      }
      return null;
    }

    // No type selected — warn when the available-room list is empty for the stay.
    if (
      form.checkIn &&
      form.checkOut &&
      filteredRooms.length === 0 &&
      allRoomNos.length > 0
    ) {
      return "No room available";
    }

    return null;
  }, [
    form.roomType,
    form.checkIn,
    form.checkOut,
    form.roomNumber,
    filteredRooms,
    availableByType,
    allRoomNos.length,
  ]);

  const completion = useMemo(() => {
    const fields = [
      form.firstName, form.lastName, form.mobile,
      form.checkIn, form.checkOut, form.roomType,
    ];
    const filled = fields.filter((f) => String(f).trim()).length;
    return Math.round((filled / fields.length) * 100);
  }, [form]);

  const currentStep: Step = savedStatus
    ? "done"
    : !form.firstName || !form.lastName || !form.mobile
      ? "guest"
      : !form.checkIn || !form.checkOut || !form.roomType
        ? "booking"
        : "payment";

  const stepIndex = steps.findIndex((s) => s.id === currentStep);

  const update = (field: string, value: string | number) => {
    const guestContactFields = ["firstName", "lastName", "mobile", "email"];
    if (form.guestId && guestContactFields.includes(field)) return;

    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "roomType") {
        const selectedType = String(value);
        if (selectedType) {
          const currentRoomType = prev.roomNumber
            ? typeByRoomNo[prev.roomNumber]
            : "";
          if (!prev.roomNumber || currentRoomType !== selectedType) {
            next.roomNumber = "";
          }
        }
        setRateOverride(null);
      }
      if (field === "tariffPlan") {
        setRateOverride(null);
      }
      if (field === "paymentMode" && !reservationPaymentModesNeedingExternalRef.has(String(value))) {
        next.externalReference = "";
      }
      if (field === "checkIn" && typeof value === "string") {
        if (next.checkOut && next.checkOut <= value) {
          next.checkOut = getNextDayString(value);
        }
      }
      return next;
    });
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setSavedStatus(null);
  };

  const applyGuestProfile = (guest: GuestProfile) => {
    const { title: _title, ...fields } = guestToFormFields(guest);
    setForm((prev) => ({
      ...prev,
      ...fields,
      bookingType: prev.bookingType,
      companyName: prev.companyName,
      companyId: prev.companyId,
      checkIn: prev.checkIn,
      checkOut: prev.checkOut,
      adults: prev.adults,
      children: prev.children,
      roomType: prev.roomType,
      roomNumber: prev.roomNumber,
      tariffPlan: prev.tariffPlan,
      mealPlan: prev.mealPlan,
      source: prev.source,
      advancePaid: prev.advancePaid,
      paymentMode: prev.paymentMode,
      externalReference: prev.externalReference,
      notes: prev.notes,
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.firstName;
      delete next.lastName;
      delete next.mobile;
      delete next.email;
      return next;
    });
    setSavedStatus(null);
  };

  const clearLinkedGuest = () => {
    setForm((prev) => ({
      ...prev,
      guestId: "",
      firstName: "",
      lastName: "",
      mobile: "",
      email: "",
      nationality: "",
      idProofType: "",
      idNumber: "",
      address: "",
      gender: "",
      dob: "",
      city: "",
      state: "",
      country: "",
      pincode: "",
      preferences: [],
      loyaltyPoints: 0,
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.firstName;
      delete next.lastName;
      delete next.mobile;
      delete next.email;
      return next;
    });
    setSavedStatus(null);
  };

  const guestFieldsLocked = Boolean(form.guestId);
  const lockedInputClass = cn(inputClass, "bg-slate-50 text-slate-700 cursor-not-allowed");

  const suggestedGuestByMobile = useMemo(() => {
    if (guestFieldsLocked || form.mobile.trim().length < 10) return null;
    return findGuestByMobile(guestProfiles, form.mobile) ?? null;
  }, [guestFieldsLocked, form.mobile, guestProfiles]);

  const suggestedGuestByEmail = useMemo(() => {
    if (guestFieldsLocked || !form.email.trim().includes("@")) return null;
    const match = findGuestByEmail(guestProfiles, form.email);
    if (!match) return null;
    if (suggestedGuestByMobile?.id === match.id) return null;
    return match;
  }, [guestFieldsLocked, form.email, guestProfiles, suggestedGuestByMobile]);

  const checkGuestUniqueness = (guestId = form.guestId) => {
    const next: Record<string, string> = {};
    if (guestId) return next;

    if (suggestedGuestByMobile) {
      next.mobile = "This mobile number is already registered.";
    }

    if (suggestedGuestByEmail) {
      next.email = "This email is already registered.";
    }

    return next;
  };

  const validateGuestContact = () => {
    const uniqueness = checkGuestUniqueness();
    setErrors((prev) => {
      const next = { ...prev };
      if (uniqueness.mobile) next.mobile = uniqueness.mobile;
      else delete next.mobile;
      if (uniqueness.email) next.email = uniqueness.email;
      else delete next.email;
      return next;
    });
  };

  useEffect(() => {
    if (guestFieldsLocked) return;
    if (form.mobile.length >= 10 || form.email.trim().includes("@")) {
      validateGuestContact();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync duplicate hints while typing
  }, [form.mobile, form.email, guestFieldsLocked, guestProfiles]);

  const validate = () => {
    const today = getTodayString();
    const next: Record<string, string> = {};
    if (!form.firstName.trim()) next.firstName = "Required";
    if (!form.lastName.trim()) next.lastName = "Required";
    if (!form.mobile.trim()) next.mobile = "Required";
    if (!form.email.trim()) next.email = "Required";
    if (!form.bookingType) next.bookingType = "Required";
    if (
      form.bookingType === "Company" &&
      !form.companyId &&
      (!isEditMode || !form.companyName.trim())
    ) {
      next.companyName = "Please select a company from the list";
    }
    if (!form.checkIn) {
      next.checkIn = "Required";
    } else if (!isEditMode && form.checkIn < today) {
      next.checkIn = "Check-in date cannot be in the past";
    }
    if (!form.checkOut) {
      next.checkOut = "Required";
    } else if (!isEditMode && form.checkOut < today) {
      next.checkOut = "Check-out date cannot be in the past";
    } else if (form.checkIn && form.checkOut <= form.checkIn) {
      next.checkOut = "Check-out date must be after check-in date";
    }
    if (!form.roomType && !stayLocked) next.roomType = "Required";
    if (!stayLocked && roomRate <= 0) next.roomRate = "Enter a rate per night";
    if (stayLocked) {
      delete next.checkIn;
      delete next.checkOut;
    } else if (form.advancePaid > 0) {
      if (!form.paymentMode.trim()) {
        next.paymentMode = "Required when advance is collected";
      }
      if (
        form.paymentMode.trim() &&
        reservationPaymentModesNeedingExternalRef.has(form.paymentMode) &&
        !form.externalReference.trim()
      ) {
        next.externalReference =
          form.paymentMode === "UPI"
            ? "Required — enter UPI transaction ID from your payment app"
            : "Required — enter card auth / reference from POS or bank";
      }
    }
    if (!stayLocked && form.advancePaid > totalAmount && totalAmount > 0) {
      next.advancePaid = "Advance cannot exceed total amount";
    }
    Object.assign(next, checkGuestUniqueness());
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async () => {
    if (saving) return;

    if (!validate()) {
      setToastVariant("error");
      const hasDuplicate =
        !form.guestId && (Boolean(suggestedGuestByMobile) || Boolean(suggestedGuestByEmail));
      setToast(
        hasDuplicate
          ? "This guest already exists — click the recommendation below mobile or email to use their profile."
          : "Please fill in all required fields marked with *.",
      );
      return;
    }

    setSaving(true);
    try {
      let finalGuestId = form.guestId;
      const guestNameStr = `${form.firstName} ${form.lastName}`.trim();

      if (!finalGuestId) {
        const created = await guestService.create({
          name: guestNameStr,
          mobile: form.mobile,
          email: form.email,
          nationality: form.nationality || "Indian",
          gender: form.gender || "",
          dob: form.dob || "",
          address: form.address || "",
          city: form.city || "",
          state: form.state || "",
          country: form.country || "",
          pincode: form.pincode || "",
          loyaltyPoints: 100,
          idType: form.idProofType || "Aadhaar",
          idNumber: form.idNumber || "",
          memberSince: new Date().toLocaleString("en-IN", { month: "short", year: "numeric" }),
          preferences: form.preferences || [],
        });
        finalGuestId = created.id;
      }

      const payload = {
        guestId: finalGuestId!,
        roomRefId:
          (form.roomNumber && roomIdByNo[form.roomNumber]) ||
          form.roomNumber ||
          undefined,
        sourceId: form.source || undefined,
        checkIn: form.checkIn,
        checkOut: form.checkOut,
        nights,
        adults: form.adults,
        children: form.children,
        tariffPlan: form.tariffPlan || "BAR",
        mealPlan: form.mealPlan || "EP",
        roomRate,
        totalAmount,
        advancePaid: form.advancePaid,
        paymentMode: form.paymentMode || undefined,
        externalReference: form.externalReference.trim() || undefined,
        balance: pendingAmount,
        bookingType: form.bookingType || undefined,
        companyName: form.bookingType === "Company" ? form.companyName : "",
        companyId: form.bookingType === "Company" ? form.companyId || null : null,
        specialRequests: form.notes || undefined,
      };

      const booking = stayLocked
        ? await reservationService.update(editBookingId, {
            guestId: payload.guestId,
            sourceId: payload.sourceId,
            adults: payload.adults,
            children: payload.children,
            bookingType: payload.bookingType,
            companyName: payload.companyName,
            companyId: payload.companyId,
            specialRequests: payload.specialRequests,
          })
        : isEditMode
        ? await reservationService.update(editBookingId, {
            ...payload,
            status: editBookingStatus ?? undefined,
          })
        : await reservationService.create({
            ...payload,
            status: "Reserved",
            bookedBy: currentUser.name,
          });

      const savedStatusLabel = booking.status ?? (isEditMode ? editBookingStatus : "Reserved");
      setSavedStatus(savedStatusLabel ?? "Reserved");
      setSavedBookingNo(displayBookingNo(booking));
      setToastVariant("success");
      setToast(
        isEditMode
          ? `Booking ${displayBookingNo(booking)} updated for ${form.firstName} ${form.lastName}. Total: ${formatINR(totalAmount)}`
          : `Reservation ${displayBookingNo(booking)} saved as Reserved for ${form.firstName} ${form.lastName}. Total: ${formatINR(totalAmount)}`,
      );
    } catch (e) {
      setToastVariant("error");
      setToast(e instanceof Error ? e.message : "Failed to save reservation");
    } finally {
      setSaving(false);
    }
  };

  const showExternalReference = reservationPaymentModesNeedingExternalRef.has(
    form.paymentMode,
  );
  const externalReferenceRequired =
    form.advancePaid > 0 && showExternalReference;

  const guestName = [form.firstName, form.lastName].filter(Boolean).join(" ") || "Guest";

  if (editLoading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center p-8">
        <p className="text-sm text-slate-500">Loading booking…</p>
      </div>
    );
  }

  if (editLoadError) {
    return (
      <div className="space-y-4 p-6">
        <AlertBanner variant="error" message={editLoadError} />
        <Button variant="outline" onClick={() => window.history.back()}>
          Back to All Bookings
        </Button>
      </div>
    );
  }

  return (
    <div className="relative space-y-6">
      {saving && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 backdrop-blur-[2px]"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="mx-4 flex max-w-sm flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white px-8 py-10 shadow-2xl">
            <Loader2 className="h-10 w-10 animate-spin text-emerald-700" />
            <div className="text-center">
              <p className="text-base font-semibold text-slate-900">
                {isEditMode ? "Updating reservation…" : "Saving reservation…"}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Please wait while we confirm your booking
              </p>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <AlertBanner variant={toastVariant} message={toast} onDismiss={() => setToast(null)} />
      )}

      <FOPageHeader
        eyebrow="Reservations"
        title={isEditMode ? "Edit Reservation" : "New Reservation"}
        description={
          isEditMode
            ? "Update guest contact and booking details for this reservation."
            : "Capture essential guest contact and booking details. Full guest profile is completed at check-in."
        }
        badge={
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50 to-green-50 px-4 py-2.5">
            <CalendarDays className="h-4 w-4 text-emerald-700" />
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Booking No.</p>
              <p className="text-sm font-bold text-slate-800">
                {isEditMode && savedBookingNo ? savedBookingNo : "Assigned on save"}
              </p>
            </div>
          </div>
        }
      />

      {/* Stepper */}
      {!savedStatus && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-500">Form progress</span>
            <span className="font-semibold text-emerald-700">{completion}% complete</span>
          </div>
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-700 transition-all duration-300"
              style={{ width: `${completion}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 overflow-x-auto scrollbar-none">
            {steps.slice(0, 3).map((step, i) => {
              const isActive = i === stepIndex;
              const isDone = i < stepIndex;
              return (
                <div key={step.id} className="flex min-w-0 flex-1 items-center">
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                      isDone && "bg-emerald-500 text-white",
                      isActive && !isDone && "bg-emerald-700 text-white ring-4 ring-emerald-100",
                      !isActive && !isDone && "bg-slate-100 text-slate-400",
                    )}>
                      {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : step.num}
                    </div>
                    <span className={cn("hidden text-xs font-medium sm:block", isActive ? "text-emerald-700" : isDone ? "text-emerald-600" : "text-slate-400")}>
                      {step.label}
                    </span>
                  </div>
                  {i < 2 && (
                    <div className={cn("mx-2 h-0.5 min-w-[12px] flex-1 rounded-full", i < stepIndex ? "bg-emerald-300" : "bg-slate-200")} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {savedStatus ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 p-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-200">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <p className="mt-4 text-xl font-bold text-slate-900">
            {isEditMode ? "Reservation Updated" : "Reservation Saved"}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {savedBookingNo} · {guestName} · {savedStatus}
          </p>
          <p className="mt-1 text-sm font-semibold text-emerald-700">{formatINR(totalAmount)} total</p>
          <div className="mt-6 flex gap-3">
            <Button variant="outline" onClick={() => window.location.reload()}>New Reservation</Button>
            <Button className="bg-emerald-700 hover:bg-emerald-800" onClick={() => window.history.back()}>Back to List</Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Form columns */}
          <div className="space-y-5 lg:col-span-2">
            <SectionCard
              icon={User}
              title="Guest Details"
              description="Basic contact only — ID, address, and other details are collected at check-in"
              action={
                form.guestId ? (
                  <Link
                    href={guestProfileHref({ id: form.guestId }, { edit: true })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Guest
                  </Link>
                ) : undefined
              }
            >
              <FormField label="Search Guest" className="sm:col-span-2 lg:col-span-3">
                <GuestProfileSearchSelect
                  value={
                    form.guestId
                      ? [form.firstName, form.lastName].filter(Boolean).join(" ")
                      : form.firstName
                  }
                  selectedGuestId={form.guestId || null}
                  onChange={(v) => {
                    if (form.guestId) return;
                    const { firstName, lastName } = splitGuestName(v);
                    setForm((prev) => ({
                      ...prev,
                      firstName: lastName ? firstName : v.trim(),
                      lastName: lastName || prev.lastName,
                    }));
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.firstName;
                      delete next.mobile;
                      delete next.email;
                      return next;
                    });
                    setSavedStatus(null);
                  }}
                  onSelectGuest={applyGuestProfile}
                  onClear={clearLinkedGuest}
                  placeholder="Search by name, mobile, or email…"
                  inputClassName={inputClass}
                />
                {form.guestId && (
                  <p className="mt-1.5 text-xs font-medium text-emerald-700">
                    Guest profile linked — contact fields are locked. Use ✕ on search to clear and enter a different guest.
                  </p>
                )}
                {errors.firstName && <p className="text-xs text-red-500">{errors.firstName}</p>}
              </FormField>
              <FormField label="First Name" required>
                <TextInput
                  className={guestFieldsLocked ? lockedInputClass : inputClass}
                  placeholder="Enter first name"
                  autoComplete="off"
                  readOnly={guestFieldsLocked}
                  value={form.firstName}
                  onChange={(e) => update("firstName", e.target.value)}
                />
                {errors.firstName && (
                  <p className="text-xs text-red-500">{errors.firstName}</p>
                )}
              </FormField>
              <FormField label="Last Name" required>
                <TextInput
                  className={guestFieldsLocked ? lockedInputClass : inputClass}
                  placeholder="Enter last name"
                  autoComplete="off"
                  readOnly={guestFieldsLocked}
                  value={form.lastName}
                  onChange={(e) => update("lastName", e.target.value)}
                />
                {errors.lastName && <p className="text-xs text-red-500">{errors.lastName}</p>}
              </FormField>
              <FormField label="Mobile" required>
                <TextInput
                  className={guestFieldsLocked ? lockedInputClass : inputClass}
                  type="tel"
                  inputMode="numeric"
                  placeholder="Enter mobile number"
                  autoComplete="off"
                  readOnly={guestFieldsLocked}
                  value={form.mobile}
                  onChange={(e) => update("mobile", e.target.value.replace(/\D/g, ""))}
                  onBlur={guestFieldsLocked ? undefined : validateGuestContact}
                  maxLength={10}
                />
                {errors.mobile && !suggestedGuestByMobile && (
                  <p className="text-xs text-red-500">{errors.mobile}</p>
                )}
                {suggestedGuestByMobile && (
                  <GuestExistingProfileSuggestion
                    guest={suggestedGuestByMobile}
                    fieldLabel="mobile"
                    onSelect={applyGuestProfile}
                  />
                )}
              </FormField>
              <FormField label="Email" required>
                <TextInput
                  className={guestFieldsLocked ? lockedInputClass : inputClass}
                  type="email"
                  placeholder="Enter email"
                  autoComplete="off"
                  readOnly={guestFieldsLocked}
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  onBlur={guestFieldsLocked ? undefined : validateGuestContact}
                />
                {errors.email && !suggestedGuestByEmail && (
                  <p className="text-xs text-red-500">{errors.email}</p>
                )}
                {suggestedGuestByEmail && (
                  <GuestExistingProfileSuggestion
                    guest={suggestedGuestByEmail}
                    fieldLabel="email"
                    onSelect={applyGuestProfile}
                  />
                )}
              </FormField>
            </SectionCard>

            <SectionCard
              icon={BedDouble}
              title="Booking Details"
              description={
                stayLocked
                  ? "Guest has checked out — dates, room, and tariff are locked. Booking type, guests, and source can still be corrected."
                  : "Stay dates, room allocation, tariff, and booking type"
              }
            >
              <FormField label="Check-in Date" required>
                <TextInput
                  className={inputClass}
                  type="date"
                  disabled={stayLocked}
                  min={stayLocked ? undefined : todayStr}
                  value={form.checkIn}
                  onChange={(e) => update("checkIn", e.target.value)}
                />
                {errors.checkIn && <p className="text-xs text-red-500">{errors.checkIn}</p>}
              </FormField>
              <FormField label="Check-out Date" required>
                <TextInput
                  className={inputClass}
                  type="date"
                  disabled={stayLocked}
                  min={form.checkIn || todayStr}
                  value={form.checkOut}
                  onChange={(e) => update("checkOut", e.target.value)}
                />
                {errors.checkOut && <p className="text-xs text-red-500">{errors.checkOut}</p>}
              </FormField>
              <FormField label="Nights">
                <TextInput className={cn(inputClass, "bg-slate-50")} type="number" value={nights} readOnly />
              </FormField>
              <FormField label="Adults">
                <TextInput className={inputClass} type="number" min={1} value={form.adults} onChange={(e) => update("adults", Number(e.target.value))} />
              </FormField>
              <FormField label="Children">
                <TextInput className={inputClass} type="number" min={0} value={form.children} onChange={(e) => update("children", Number(e.target.value))} />
              </FormField>
              <FormField label="Booking Type" required>
                <SearchSelect
                  options={[...bookingTypeOptions]}
                  selectedId={form.bookingType || null}
                  placeholder="Search booking type…"
                  inputClassName={inputClass}
                  onSelect={(option) => {
                    update("bookingType", option.id);
                    if (option.id === "Individual") {
                      update("companyName", "");
                      update("companyId", "");
                    }
                  }}
                  onClear={() => {
                    update("bookingType", "");
                    update("companyName", "");
                    update("companyId", "");
                  }}
                />
                {errors.bookingType && <p className="text-xs text-red-500">{errors.bookingType}</p>}
              </FormField>
              {form.bookingType === "Company" && (
                <FormField label="Company" required className="sm:col-span-2">
                  <CompanySearchSelect
                    value={form.companyName}
                    selectedCompanyId={form.companyId || null}
                    onChange={(v) => {
                      update("companyName", v);
                      update("companyId", "");
                    }}
                    onSelect={(c) => {
                      update("companyName", c.name);
                      update("companyId", c.id);
                    }}
                    onClear={() => {
                      update("companyName", "");
                      update("companyId", "");
                    }}
                    placeholder="Search company name or code…"
                    inputClassName={inputClass}
                  />
                  {errors.companyName && <p className="text-xs text-red-500">{errors.companyName}</p>}
                </FormField>
              )}
              <FormField label="Room Type" required>
                <SearchSelect
                  options={roomTypeSelectOptions}
                  selectedId={form.roomType || null}
                  placeholder="Search room type…"
                  inputClassName={inputClass}
                  disabled={stayLocked}
                  onSelect={(opt) => update("roomType", opt.id)}
                  onClear={() => update("roomType", "")}
                  renderOption={(opt) => (
                    <RoomTypeAvailabilityOption
                      label={opt.label}
                      count={Number(opt.hint ?? 0)}
                    />
                  )}
                />
                {!stayLocked && (
                  <IncludeDirtyRoomsToggle
                    checked={includeDirty}
                    onChange={(checked) => {
                      setIncludeDirty(checked);
                      if (!checked && dirtyRoomNos.has(form.roomNumber)) update("roomNumber", "");
                    }}
                  />
                )}
                {errors.roomType && <p className="text-xs text-red-500">{errors.roomType}</p>}
              </FormField>
              <FormField label="Room Number">
                <SearchSelect
                  options={roomSelectOptions}
                  selectedId={form.roomNumber || null}
                  disabled={stayLocked}
                  placeholder={
                    filteredRooms.length === 0 &&
                    (Boolean(form.roomType) ||
                      Boolean(form.checkIn && form.checkOut))
                      ? "No room available"
                      : "Search available room…"
                  }
                  inputClassName={inputClass}
                  onSelect={(opt) => {
                    const roomNo = opt.id;
                    const inferredType = typeByRoomNo[roomNo] || "";
                    setForm((prev) => ({
                      ...prev,
                      roomNumber: roomNo,
                      roomType: inferredType || prev.roomType,
                    }));
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.roomType;
                      return next;
                    });
                    setSavedStatus(null);
                  }}
                  onClear={() => update("roomNumber", "")}
                />
                {roomAvailabilityWarning && !stayLocked && (
                  <p className="text-xs font-medium text-red-600">
                    {roomAvailabilityWarning}
                  </p>
                )}
              </FormField>
              <FormField label="Tariff Plan">
                <SearchSelect
                  options={
                    tariffPlanOptions.length > 0
                      ? tariffPlanOptions
                      : tariffPlans.map((p) => ({
                        id: p,
                        label: p,
                        hint: `${formatINR(tariffByPlanMap[p] ?? 0)}/night`,
                      }))
                  }
                  selectedId={form.tariffPlan || null}
                  placeholder="Search tariff plan…"
                  inputClassName={inputClass}
                  disabled={stayLocked}
                  onSelect={(opt) => {
                    update("tariffPlan", opt.id);
                    const selected = tariffPlanOptions.find((p) => p.id === opt.id);
                    if (selected?.mealPlan && !form.mealPlan) {
                      update("mealPlan", selected.mealPlan);
                    }
                  }}
                  onClear={() => update("tariffPlan", "")}
                />
              </FormField>
              <FormField label="Rate per Night (₹)">
                <TextInput
                  className={inputClass}
                  type="number"
                  min={0}
                  step={1}
                  disabled={stayLocked}
                  placeholder={
                    defaultRoomRate > 0
                      ? String(defaultRoomRate)
                      : "Enter nightly rate"
                  }
                  value={roomRate > 0 ? roomRate : ""}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") {
                      setRateOverride(null);
                    } else {
                      setRateOverride(Math.max(0, Number(raw) || 0));
                    }
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.roomRate;
                      return next;
                    });
                    setSavedStatus(null);
                  }}
                />
                {errors.roomRate && (
                  <p className="text-xs text-red-500">{errors.roomRate}</p>
                )}
              </FormField>
              <FormField label="Meal Plan">
                <SearchSelect
                  options={mealPlans.map((m) => ({ id: m, label: m }))}
                  selectedId={form.mealPlan || null}
                  placeholder="Search meal plan…"
                  inputClassName={inputClass}
                  disabled={stayLocked}
                  onSelect={(opt) => update("mealPlan", opt.id)}
                  onClear={() => update("mealPlan", "")}
                />
              </FormField>
              <FormField label="Source">
                <SearchSelect
                  options={sourceOptions}
                  selectedId={form.source || null}
                  placeholder="Search source…"
                  inputClassName={inputClass}
                  onSelect={(opt) => update("source", opt.id)}
                  onClear={() => update("source", "")}
                />
              </FormField>
            </SectionCard>

            {stayLocked ? (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                Payments for a checked-out booking are recorded from the booking details page using Add Payment.
              </p>
            ) : (
            <SectionCard
              icon={CreditCard}
              title="Payment"
              description="Collect advance manually — no payment gateway; enter external transaction ID for UPI / card"
            >
              <FormField label="Advance Paid">
                <TextInput
                  className={inputClass}
                  type="number"
                  min={0}
                  placeholder="Enter advance amount"
                  value={form.advancePaid || ""}
                  onChange={(e) => update("advancePaid", Number(e.target.value) || 0)}
                />
                {errors.advancePaid && (
                  <p className="text-xs text-red-500">{errors.advancePaid}</p>
                )}
              </FormField>
              <FormField label="Payment Mode">
                <SearchSelect
                  options={paymentModes.map((m) => ({ id: m, label: m }))}
                  selectedId={form.paymentMode || null}
                  placeholder="Select payment mode…"
                  inputClassName={inputClass}
                  onSelect={(opt) => update("paymentMode", opt.id)}
                  onClear={() => {
                    update("paymentMode", "");
                    update("externalReference", "");
                  }}
                />
                {errors.paymentMode && (
                  <p className="text-xs text-red-500">{errors.paymentMode}</p>
                )}
              </FormField>
              <FormField label="Pending Amount">
                <TextInput
                  className={cn(inputClass, "bg-slate-50 font-semibold")}
                  type="number"
                  placeholder="Auto-calculated"
                  value={pendingAmount || ""}
                  readOnly
                />
              </FormField>
              {showExternalReference && (
                <FormField
                  label="External Reference ID"
                  required={externalReferenceRequired}
                  className="sm:col-span-2 lg:col-span-3"
                  helperText={
                    form.advancePaid > 0
                      ? "Payment was taken outside the PMS — paste the UPI or card transaction ID here"
                      : "Enter advance amount above — then paste the UPI / card transaction ID from your payment app"
                  }
                >
                  <TextInput
                    className={cn(
                      inputClass,
                      "border-emerald-300 ring-1 ring-emerald-100 focus:border-emerald-500",
                    )}
                    value={form.externalReference}
                    placeholder={
                      form.paymentMode === "UPI"
                        ? "e.g. UPI987654321"
                        : "e.g. AUTH123456 or bank ref"
                    }
                    onChange={(e) => update("externalReference", e.target.value)}
                  />
                  {errors.externalReference && (
                    <p className="text-xs text-red-500">{errors.externalReference}</p>
                  )}
                </FormField>
              )}
            </SectionCard>
            )}
          </div>

          {/* Sticky summary sidebar */}
          <div className="lg:col-span-1">
            <div className="sticky top-4 space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Booking Summary</p>
                <p className="mt-2 text-lg font-bold text-slate-900">{guestName}</p>
                <p className="text-xs text-slate-500">
                  {isEditMode && savedBookingNo
                    ? savedBookingNo
                    : "Auto-assigned on save (BK-0, BK-1, …)"}
                </p>

                <div className="mt-4 space-y-2.5 text-sm">
                  {[
                    { icon: CalendarDays, label: "Check-in", value: form.checkIn || "—" },
                    { icon: CalendarDays, label: "Check-out", value: form.checkOut || "—" },
                    { icon: BedDouble, label: "Room", value: form.roomType ? `${form.roomNumber || "TBA"} · ${form.roomType}` : "—" },
                    { icon: Users, label: "Guests", value: form.adults ? `${form.adults} Adult${form.adults !== 1 ? "s" : ""}${form.children ? `, ${form.children} Child${form.children !== 1 ? "ren" : ""}` : ""}` : "—" },
                    { icon: form.bookingType === "Company" ? Building2 : User, label: "Booking Type", value: form.bookingType === "Company" ? `${form.companyName || "Company"}` : form.bookingType === "Individual" ? "Individual" : "—" },
                    { icon: MapPin, label: "Source", value: form.source || "—" },
                    {
                      icon: CheckCircle2,
                      label: "Status",
                      value: isEditMode ? (editBookingStatus ?? "—") : "Reserved",
                    },
                  ].map(({ icon: Icon, label, value }) => (
                    <div key={label} className="flex items-start gap-2.5">
                      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase text-slate-400">{label}</p>
                        <p className="truncate font-medium text-slate-800">{value}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {nights > 0 && (
                  <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-sm">
                    <div className="flex justify-between text-slate-600">
                      <span>{formatINR(roomRate)} × {nights} night{nights !== 1 ? "s" : ""}</span>
                      <span>{formatINR(totalAmount)}</span>
                    </div>
                    {form.advancePaid > 0 && (
                      <>
                        <div className="flex justify-between text-emerald-600">
                          <span>Advance amount</span>
                          <span>− {formatINR(form.advancePaid)}</span>
                        </div>
                        {form.paymentMode && (
                          <div className="flex justify-between text-slate-500 text-xs">
                            <span>Payment method</span>
                            <span>{form.paymentMode}</span>
                          </div>
                        )}
                        {form.externalReference.trim() &&
                          reservationPaymentModesNeedingExternalRef.has(form.paymentMode) && (
                          <div className="flex justify-between text-slate-500 text-xs">
                            <span>External ref</span>
                            <span className="truncate max-w-[140px]">{form.externalReference}</span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div className="mt-4 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-900 p-4 text-white">
                  <p className="text-xs font-medium text-emerald-100">Estimated Total</p>
                  <p className="text-2xl font-bold">{nights > 0 ? formatINR(totalAmount) : "—"}</p>
                  {nights > 0 && form.advancePaid > 0 && (
                    <p className="mt-0.5 text-xs text-emerald-200">Pending: {formatINR(pendingAmount)}</p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-2">
                <Button
                  onClick={handleSave}
                  disabled={saving}
                  className="h-11 w-full bg-slate-900 hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {isEditMode ? "Updating…" : "Saving…"}
                    </span>
                  ) : isEditMode ? (
                    "Update Reservation"
                  ) : (
                    "Save Reservation"
                  )}
                </Button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => window.history.back()}
                  className="w-full py-2 text-sm font-medium text-slate-500 hover:text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
