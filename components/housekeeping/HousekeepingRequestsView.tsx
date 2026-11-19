"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useHousekeeping } from "@/components/housekeeping/HousekeepingContext";
import { roomService, type RoomDto } from "@/services/front-office/rooms";
import { reservationService } from "@/services/front-office/reservations";
import type { ReservationBooking } from "@/app/data/types";
import { Sparkles, Bell, Clock, CheckCircle2, User, Plus, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/frontoffice/ui/Drawer";
import { TextInput, SelectInput, FormField, TextAreaInput } from "@/components/frontoffice/ui";
import { getSmartStaffRecommendation } from "@/components/housekeeping/HousekeepingActions";
import { OperationsToolbar, OperationsFilterDrawer } from "@/components/housekeeping/OperationsToolbar";
import { CreateCleaningTaskForm } from "@/components/housekeeping/CreateCleaningTaskForm";
import { HkCardListSkeleton, HkTableSkeleton } from "@/components/housekeeping/HkSkeletons";
import { hkGuestRequestService } from "@/services/housekeeping";
import {
  formatGuestRequestTypeLabel,
  parseLaundryRequest,
  type GuestRequestDto,
} from "@/components/housekeeping/guestRequestUtils";
import type { HousekeepingRequest } from "@/app/data/frontoffice/modules";

const LAUNDRY_SERVICES = ["Wash & Iron", "Dry Clean", "Iron Only"] as const;

function statusBadgeClass(status: HousekeepingRequest["status"]) {
  if (status === "Completed") return "bg-emerald-50 text-emerald-700";
  if (status === "In Progress") return "bg-amber-50 text-amber-700";
  if (status === "Cancelled") return "bg-slate-100 text-slate-500";
  return "bg-red-50 text-red-700";
}

function toGuestRequestDto(req: HousekeepingRequest): GuestRequestDto {
  return {
    id: req.apiId ?? req.id,
    requestNumber: req.id,
    roomId: req.roomId ?? "",
    roomNo: req.room,
    bookingId: req.bookingId ?? null,
    bookingNo: req.bookingNo,
    guestName: req.guest,
    requestType: req.requestType,
    description: req.issue,
    status: "PENDING",
    priority: req.priority.toUpperCase(),
  };
}

/** Guest-QR requests wait for staff to turn them into a task / laundry job. */
function reviewAction(req: HousekeepingRequest): "cleaning" | "laundry" | null {
  if (!req.fromGuestQr || req.status !== "Open") return null;
  if (req.requestType === "CLEANING") return "cleaning";
  if (req.requestType === "LAUNDRY") return "laundry";
  return null;
}

function errorMessage(e: unknown, fallback: string) {
  return e instanceof Error && e.message ? e.message : fallback;
}

const REQUEST_ITEMS = [
  "Extra Towels",
  "Extra Pillows",
  "Extra Blanket",
  "Water Bottles",
  "Toiletries Kit",
  "Tea & Coffee Sachets",
  "Baby Cot",
  "Hair Dryer",
  "Minibar Refill",
  "Room Cleaning (On-Demand)",
  "Iron & Ironing Board",
];

const CHECKED_IN_STATUSES = ["Checked In", "In-House"] as const;

export function HousekeepingRequestsView() {
  const {
    requests,
    staff,
    rooms,
    loading,
    ensureLoaded,
    addHKRequest,
    assignHKRequest,
    completeHKRequest,
    updateHKRequest,
    currentUsername,
    refreshFromApi,
  } = useHousekeeping();

  useEffect(() => {
    void ensureLoaded(["guestRequests", "staff", "rooms"]);
  }, [ensureLoaded]);

  const [cleaningFrom, setCleaningFrom] = useState<GuestRequestDto | null>(null);
  const [foRooms, setFoRooms] = useState<RoomDto[]>([]);
  const [laundryFrom, setLaundryFrom] = useState<HousekeepingRequest | null>(null);
  const [laundryService, setLaundryService] = useState<string>(LAUNDRY_SERVICES[0]);
  const [laundryUrgency, setLaundryUrgency] = useState<"Normal" | "Express">("Normal");
  const [laundryNotes, setLaundryNotes] = useState("");
  const [declineFrom, setDeclineFrom] = useState<HousekeepingRequest | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const openCreateCleaning = (req: HousekeepingRequest) => {
    setReviewError(null);
    setCleaningFrom(toGuestRequestDto(req));
    if (foRooms.length === 0) {
      void roomService.list().then(setFoRooms).catch(() => setFoRooms([]));
    }
  };

  const openCreateLaundry = (req: HousekeepingRequest) => {
    const parsed = parseLaundryRequest(req.issue);
    setReviewError(null);
    setLaundryService(parsed.serviceType);
    setLaundryUrgency(parsed.urgency as "Normal" | "Express");
    setLaundryNotes(parsed.notes);
    setLaundryFrom(req);
  };

  const openDecline = (req: HousekeepingRequest) => {
    setReviewError(null);
    setDeclineReason("");
    setDeclineFrom(req);
  };

  const openReview = (req: HousekeepingRequest) => {
    const action = reviewAction(req);
    if (action === "cleaning") openCreateCleaning(req);
    else if (action === "laundry") openCreateLaundry(req);
  };

  const handleCreateLaundryJob = async () => {
    if (!laundryFrom) return;
    setReviewBusy(true);
    setReviewError(null);
    try {
      await hkGuestRequestService.createLaundryJob(laundryFrom.apiId ?? laundryFrom.id, {
        serviceType: laundryService,
        urgency: laundryUrgency,
        notes: laundryNotes.trim() || undefined,
      });
      setLaundryFrom(null);
      await refreshFromApi(["guestRequests", "laundry"]);
    } catch (e) {
      setReviewError(errorMessage(e, "Could not create the laundry job."));
    } finally {
      setReviewBusy(false);
    }
  };

  const handleDecline = async () => {
    if (!declineFrom) return;
    setReviewBusy(true);
    setReviewError(null);
    try {
      await hkGuestRequestService.cancel(declineFrom.apiId ?? declineFrom.id, {
        notes: declineReason.trim() ? `Declined: ${declineReason.trim()}` : "Declined by staff",
      });
      setDeclineFrom(null);
      await refreshFromApi(["guestRequests"]);
    } catch (e) {
      setReviewError(errorMessage(e, "Could not decline the request."));
    } finally {
      setReviewBusy(false);
    }
  };

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [selectedPill, setSelectedPill] = useState("all");
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailEditMode, setDetailEditMode] = useState(false);
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
  const [detailReqId, setDetailReqId] = useState<string | null>(null);
  const [editIssue, setEditIssue] = useState("");
  const [editPriority, setEditPriority] = useState<"Low" | "Medium" | "High">("Medium");
  const [editRemarks, setEditRemarks] = useState("");

  // Form Fields
  const [checkedInRooms, setCheckedInRooms] = useState<RoomDto[]>([]);
  const [roomBookings, setRoomBookings] = useState<Map<string, ReservationBooking>>(
    new Map(),
  );
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [roomBooking, setRoomBooking] = useState<ReservationBooking | null>(null);
  const [linkBooking, setLinkBooking] = useState(true);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [selectedItem, setSelectedItem] = useState(REQUEST_ITEMS[0]);
  const [priority, setPriority] = useState<"Low" | "Medium" | "High">("Medium");
  const [remarks, setRemarks] = useState("");

  const selectedFoRoom = useMemo(
    () => checkedInRooms.find((r) => r.id === selectedRoomId),
    [checkedInRooms, selectedRoomId],
  );
  const roomNo = selectedFoRoom?.roomNo ?? "";

  useEffect(() => {
    if (!createOpen) return;

    let cancelled = false;
    setLoadingRooms(true);

    void Promise.all([
      roomService.list(),
      ...CHECKED_IN_STATUSES.map((status) =>
        reservationService.list(status).catch(() => [] as ReservationBooking[]),
      ),
    ])
      .then(([allRooms, ...bookingGroups]) => {
        if (cancelled) return;

        const bookings = bookingGroups
          .flat()
          .filter(
            (booking, index, list) =>
              list.findIndex((item) => item.id === booking.id) === index,
          );

        const bookingByRoomKey = new Map<string, ReservationBooking>();
        for (const booking of bookings) {
          if (booking.roomRefId) {
            bookingByRoomKey.set(booking.roomRefId, booking);
          }
          if (booking.roomNo) {
            bookingByRoomKey.set(booking.roomNo, booking);
          }
        }

        const occupied = allRooms
          .filter(
            (room) =>
              bookingByRoomKey.has(room.id) ||
              (room.roomNo ? bookingByRoomKey.has(room.roomNo) : false),
          )
          .sort((a, b) => a.roomNo.localeCompare(b.roomNo));

        const byRoomId = new Map<string, ReservationBooking>();
        for (const room of occupied) {
          const booking =
            bookingByRoomKey.get(room.id) ??
            (room.roomNo ? bookingByRoomKey.get(room.roomNo) : undefined);
          if (booking) byRoomId.set(room.id, booking);
        }

        setCheckedInRooms(occupied);
        setRoomBookings(byRoomId);
      })
      .catch(() => {
        if (!cancelled) {
          setCheckedInRooms([]);
          setRoomBookings(new Map());
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRooms(false);
      });

    return () => {
      cancelled = true;
    };
  }, [createOpen]);

  useEffect(() => {
    if (!createOpen || !selectedRoomId.trim()) {
      setRoomBooking(null);
      return;
    }
    const booking = roomBookings.get(selectedRoomId.trim()) ?? null;
    setRoomBooking(booking);
    setLinkBooking(true);
    setGuestName(booking?.guestName ?? "");
  }, [createOpen, selectedRoomId, roomBookings]);

  // Assignment states
  const [assignmentMode, setAssignmentMode] = useState<"Auto" | "Manual">("Auto");
  const [chosenStaff, setChosenStaff] = useState("");
  const [reassignReason, setReassignReason] = useState("");

  const formatTimeAgo = (timeStr?: string): string => {
    if (!timeStr) return "Never";
    const diffMs = Date.now() - new Date(timeStr).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins} min ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} hours ago`;
    return new Date(timeStr).toLocaleDateString();
  };

  const formatDisplayDate = (req: { createdAt: string; createdAtLabel?: string }) => {
    if (req.createdAtLabel) return req.createdAtLabel;
    if (!req.createdAt) return "";
    if (req.createdAt.includes("T")) {
      try {
        return new Date(req.createdAt).toLocaleString("en-IN", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });
      } catch {
        return req.createdAt;
      }
    }
    return req.createdAt;
  };

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      const matchSearch =
        r.room.includes(search) ||
        r.guest.toLowerCase().includes(search.toLowerCase()) ||
        r.issue.toLowerCase().includes(search.toLowerCase());
      
      const matchStatus = filterStatus === "all" || r.status === filterStatus;
      
      let matchPill = true;
      if (selectedPill === "Open") matchPill = r.status === "Open";
      else if (selectedPill === "Guest QR") matchPill = Boolean(r.fromGuestQr);
      else if (selectedPill === "Assigned")
        matchPill = r.assignedStaff !== "—" && r.status !== "Completed" && r.status !== "Cancelled";
      else if (selectedPill === "In Progress") matchPill = r.status === "In Progress";
      else if (selectedPill === "Completed") matchPill = r.status === "Completed";
      else if (selectedPill === "High") matchPill = r.priority === "High";
      else if (selectedPill === "Medium") matchPill = r.priority === "Medium";
      else if (selectedPill === "Low") matchPill = r.priority === "Low";
      else if (selectedPill === "Auto") matchPill = r.assignmentType === "Auto";
      else if (selectedPill === "Manual") matchPill = r.assignmentType === "Manual";
      else if (selectedPill === "My Requests") matchPill = r.assignedStaff === currentUsername;

      return matchSearch && matchStatus && matchPill;
    });
  }, [requests, search, filterStatus, selectedPill, currentUsername]);

  const recommendedStaffObj = useMemo(() => {
    const targetRoom = rooms.find((r) => r.roomNo === roomNo);
    const targetFloor = targetRoom?.floor || "1st Floor";
    return getSmartStaffRecommendation(staff, targetFloor);
  }, [rooms, staff, roomNo]);

  const sortedStaffList = useMemo(() => {
    const targetRoom = rooms.find((r) => r.roomNo === roomNo);
    const targetFloor = targetRoom?.floor || "1st Floor";
    
    const candidateStaff = staff.filter((s) => {
      const isHousekeeper = s.role === "Housekeeper";
      const isActive = s.status === "Active";
      const isAvailable = s.workStatus !== "Break" && s.workStatus !== "Off Shift";
      return isHousekeeper && isActive && isAvailable;
    });

    return candidateStaff.slice().sort((a, b) => {
      const tasksA = a.activeTaskCount || 0;
      const tasksB = b.activeTaskCount || 0;
      if (tasksA !== tasksB) return tasksA - tasksB;

      const floorMatchA = (a.currentFloor && targetFloor && a.currentFloor.toLowerCase() === targetFloor.toLowerCase()) ? 1 : 0;
      const floorMatchB = (b.currentFloor && targetFloor && b.currentFloor.toLowerCase() === targetFloor.toLowerCase()) ? 1 : 0;
      if (floorMatchA !== floorMatchB) {
        return floorMatchB - floorMatchA;
      }

      const timeA = a.lastAssignedTime ? new Date(a.lastAssignedTime).getTime() : 0;
      const timeB = b.lastAssignedTime ? new Date(b.lastAssignedTime).getTime() : 0;
      return timeA - timeB;
    });
  }, [staff, rooms, roomNo]);

  const selectedRequest = useMemo(() => {
    return requests.find((r) => r.id === selectedReqId);
  }, [requests, selectedReqId]);

  const detailRequest = useMemo(() => {
    return requests.find((r) => r.id === detailReqId) ?? null;
  }, [requests, detailReqId]);

  const selectedReqRecommendedStaff = useMemo(() => {
    if (!selectedRequest) return null;
    const targetRoom = rooms.find((r) => r.roomNo === selectedRequest.room);
    const targetFloor = targetRoom?.floor || "1st Floor";
    return getSmartStaffRecommendation(staff, targetFloor);
  }, [selectedRequest, rooms, staff]);

  const selectedReqSortedStaffList = useMemo(() => {
    if (!selectedRequest) return [];
    const targetRoom = rooms.find((r) => r.roomNo === selectedRequest.room);
    const targetFloor = targetRoom?.floor || "1st Floor";
    
    const candidateStaff = staff.filter((s) => {
      const isHousekeeper = s.role === "Housekeeper";
      const isActive = s.status === "Active";
      const isAvailable = s.workStatus !== "Break" && s.workStatus !== "Off Shift";
      return isHousekeeper && isActive && isAvailable;
    });

    return candidateStaff.slice().sort((a, b) => {
      const tasksA = a.activeTaskCount || 0;
      const tasksB = b.activeTaskCount || 0;
      if (tasksA !== tasksB) return tasksA - tasksB;

      const floorMatchA = (a.currentFloor && targetFloor && a.currentFloor.toLowerCase() === targetFloor.toLowerCase()) ? 1 : 0;
      const floorMatchB = (b.currentFloor && targetFloor && b.currentFloor.toLowerCase() === targetFloor.toLowerCase()) ? 1 : 0;
      if (floorMatchA !== floorMatchB) {
        return floorMatchB - floorMatchA;
      }

      const timeA = a.lastAssignedTime ? new Date(a.lastAssignedTime).getTime() : 0;
      const timeB = b.lastAssignedTime ? new Date(b.lastAssignedTime).getTime() : 0;
      return timeA - timeB;
    });
  }, [selectedRequest, staff, rooms]);

  useEffect(() => {
    if (assignmentMode === "Auto" && recommendedStaffObj) {
      setChosenStaff(recommendedStaffObj.name);
    }
  }, [recommendedStaffObj, assignmentMode]);

  useEffect(() => {
    if (assignOpen && assignmentMode === "Auto" && selectedReqRecommendedStaff) {
      setChosenStaff(selectedReqRecommendedStaff.name);
    }
  }, [selectedReqRecommendedStaff, assignmentMode, assignOpen]);

  const handleOpenAssign = (id: string) => {
    setSelectedReqId(id);
    const req = requests.find((r) => r.id === id);
    setReassignReason("");
    setAssignmentMode("Auto");
    
    const targetRoom = rooms.find((r) => r.roomNo === req?.room);
    const targetFloor = targetRoom?.floor || "1st Floor";
    const recommended = getSmartStaffRecommendation(staff, targetFloor);
    setChosenStaff(recommended?.name || "");
    
    setAssignOpen(true);
  };

  const handleOpenDetail = (id: string) => {
    setDetailReqId(id);
    setDetailEditMode(false);
    setDetailOpen(true);
  };

  const handleOpenEdit = (id: string) => {
    const req = requests.find((r) => r.id === id);
    if (!req || req.status === "Completed" || req.status === "Cancelled") return;
    setDetailReqId(id);
    setEditIssue(req.issue);
    setEditPriority(req.priority);
    setEditRemarks("");
    setDetailEditMode(true);
    setDetailOpen(true);
  };

  const handleCloseDetail = () => {
    setDetailOpen(false);
    setDetailEditMode(false);
    setDetailReqId(null);
  };

  const handleStartEdit = () => {
    if (!detailRequest) return;
    setEditIssue(detailRequest.issue);
    setEditPriority(detailRequest.priority);
    setEditRemarks("");
    setDetailEditMode(true);
  };

  const handleSaveEdit = () => {
    if (!detailReqId || !editIssue.trim()) return;
    updateHKRequest(detailReqId, {
      issue: editIssue.trim(),
      priority: editPriority,
      remarks: editRemarks.trim() || undefined,
    });
    setDetailEditMode(false);
  };

  const handleSaveRequest = () => {
    if (!selectedRoomId.trim()) return;
    addHKRequest({
      room: roomNo || selectedRoomId,
      roomId: selectedRoomId,
      bookingId: linkBooking && roomBooking?.id ? roomBooking.id : undefined,
      guest: guestName.trim() || roomBooking?.guestName || "Guest",
      issue: selectedItem + (remarks ? ` (${remarks})` : ""),
      priority,
      assignedStaff: chosenStaff || "—",
      assignmentType: assignmentMode,
      remarks,
    });
    setCreateOpen(false);
    setRemarks("");
    setSelectedRoomId("");
    setGuestName("");
    setRoomBooking(null);
  };

  const handleSaveAssignment = () => {
    if (!selectedReqId) return;
    assignHKRequest(selectedReqId, chosenStaff, assignmentMode, reassignReason);
    setAssignOpen(false);
  };

  const handleMarkComplete = (id: string) => {
    completeHKRequest(id);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Operations</span>
          <h1 className="mt-1 text-2xl font-bold text-slate-800">Guest Services Requests</h1>
          <p className="text-sm text-slate-500 font-normal">
            Track and process guest requests for linen, towels, minibars, and toiletries.
          </p>
        </div>
        <Button
          onClick={() => {
            setCreateOpen(true);
            setAssignmentMode("Auto");
            if (recommendedStaffObj) {
              setChosenStaff(recommendedStaffObj.name);
            }
          }}
          className="bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" /> New Request
        </Button>
      </div>

      {/* Standard Operations Toolbar */}
      <OperationsToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search room, guest, or request item…"
        activeFilterCount={filterStatus !== "all" ? 1 : 0}
        onOpenFilters={() => setFilterDrawerOpen(true)}
        statusTabs={[
          { id: "all", label: "All" },
          { id: "Open", label: "Open" },
          { id: "Guest QR", label: "Guest QR" },
          { id: "Assigned", label: "Assigned" },
          { id: "In Progress", label: "In Progress" },
          { id: "Completed", label: "Completed" },
          { id: "High", label: "High Priority" },
          { id: "Medium", label: "Medium" },
          { id: "Low", label: "Low" },
          { id: "My Requests", label: "My Requests" },
        ]}
        activeStatusTab={selectedPill}
        onStatusTabChange={setSelectedPill}
      />

      {/* Slide-over Filter Drawer */}
      <OperationsFilterDrawer
        open={filterDrawerOpen}
        onClose={() => setFilterDrawerOpen(false)}
        title="Filter Guest Requests"
        activeFilterCount={filterStatus !== "all" ? 1 : 0}
        onReset={() => setFilterStatus("all")}
      >
        <div className="space-y-4 select-none">
          <FormField label="Filter by Request Status">
            <SelectInput
              value={filterStatus}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFilterStatus(e.target.value)}
              className="w-full text-xs rounded-xl h-9 bg-white"
            >
              <option value="all">All Requests</option>
              <option value="Open">Open</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </SelectInput>
          </FormField>
        </div>
      </OperationsFilterDrawer>

      {/* Mobile cards */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <HkCardListSkeleton cards={4} />
        ) : filteredRequests.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No requests match your filters.</p>
        ) : (
          filteredRequests.map((req) => {
            const isOpen = req.status === "Open";
            const isProgress = req.status === "In Progress";
            return (
              <div
                key={req.id}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenDetail(req.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") handleOpenDetail(req.id);
                }}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs cursor-pointer hover:border-emerald-200 hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-800">Room {req.room}</p>
                    <p className="text-[11px] text-slate-500 font-semibold truncate">{req.guest}</p>
                    {req.bookingNo && (
                      <p className="text-[10px] text-slate-400">{req.bookingNo}</p>
                    )}
                    <RequestTags req={req} />
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase",
                      statusBadgeClass(req.status),
                    )}
                  >
                    {req.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-700 font-medium line-clamp-2">{req.issue}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[9px] font-bold uppercase",
                      req.priority === "High" ? "bg-red-50 text-red-700 border border-red-100" :
                      req.priority === "Medium" ? "bg-amber-50 text-amber-700 border border-amber-100" :
                      "bg-slate-100 text-slate-700"
                    )}
                  >
                    {req.priority}
                  </span>
                  <span>{req.assignedStaff || "Unassigned"}</span>
                  <span>·</span>
                  <span>{formatDisplayDate(req)}</span>
                </div>
                {(isOpen || isProgress) && (
                  <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                    {reviewAction(req) && (
                      <>
                        <Button
                          onClick={() => openReview(req)}
                          className="py-1.5 px-3 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white"
                        >
                          {reviewAction(req) === "laundry" ? "Create laundry job" : "Create task"}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => openDecline(req)}
                          className="py-1.5 px-3 text-[11px] font-semibold text-red-700 border-red-200"
                        >
                          Decline
                        </Button>
                      </>
                    )}
                    <Button
                      variant="outline"
                      onClick={() => handleOpenEdit(req.id)}
                      className="py-1.5 px-3 text-[11px] font-semibold text-slate-700 border-slate-200"
                    >
                      Edit
                    </Button>
                    {isOpen && !reviewAction(req) && (
                      <Button
                        variant="outline"
                        onClick={() => handleOpenAssign(req.id)}
                        className="py-1.5 px-3 text-[11px] font-semibold text-slate-700 border-slate-200"
                      >
                        Assign
                      </Button>
                    )}
                    {isProgress && (
                      <>
                        <Button
                          variant="outline"
                          onClick={() => handleOpenAssign(req.id)}
                          className="py-1.5 px-3 text-[11px] font-semibold text-slate-700 border-slate-200"
                        >
                          Reassign
                        </Button>
                        <Button
                          onClick={() => handleMarkComplete(req.id)}
                          className="py-1.5 px-3 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white"
                        >
                          Complete
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden md:block">
        {loading ? (
          <HkTableSkeleton rows={6} columns={6} />
        ) : (
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-200">
            <tr>
              <th className="px-5 py-3">Req ID</th>
              <th className="px-5 py-3">Room / Guest</th>
              <th className="px-5 py-3">Request Details</th>
              <th className="px-5 py-3">Priority</th>
              <th className="px-5 py-3">Assigned Staff</th>
              <th className="px-5 py-3">Logged At</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
            {filteredRequests.map((req) => {
              const isOpen = req.status === "Open";
              const isProgress = req.status === "In Progress";

              return (
                <tr
                  key={req.id}
                  onClick={() => handleOpenDetail(req.id)}
                  className="hover:bg-slate-50/50 cursor-pointer"
                >
                  <td className="px-5 py-4 font-semibold text-slate-500">{req.id}</td>
                  <td className="px-5 py-4">
                    <p className="font-bold text-slate-800">Room {req.room}</p>
                    <p className="text-[10px] text-slate-500 font-semibold">{req.guest}</p>
                    {req.bookingNo && (
                      <p className="text-[9px] text-slate-400">{req.bookingNo}</p>
                    )}
                    <RequestTags req={req} />
                  </td>
                  <td className="px-5 py-4 text-slate-700 font-medium max-w-xs truncate">{req.issue}</td>
                  <td className="px-5 py-4">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[9px] font-bold uppercase",
                        req.priority === "High" ? "bg-red-50 text-red-700 font-extrabold border border-red-100" :
                        req.priority === "Medium" ? "bg-amber-50 text-amber-700 border border-amber-100" :
                        "bg-slate-105 text-slate-700 bg-slate-100"
                      )}
                    >
                      {req.priority}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-slate-600 font-semibold">
                    {req.assignedStaff || "—"}
                    {req.assignedStaff && req.assignedStaff !== "—" && req.assignmentType && (
                      <span className="block text-[8px] text-slate-400 font-normal">
                        {req.assignmentType === "Auto" ? "Auto Assigned" : "Manual Override"}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-slate-400 font-normal">{formatDisplayDate(req)}</td>
                  <td className="px-5 py-4">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase",
                        statusBadgeClass(req.status),
                      )}
                    >
                      {req.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right space-x-1.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    {reviewAction(req) && (
                      <>
                        <Button
                          onClick={() => openReview(req)}
                          className="py-1 px-2.5 text-[10px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white"
                        >
                          {reviewAction(req) === "laundry" ? "Create laundry job" : "Create task"}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => openDecline(req)}
                          className="py-1 px-2.5 text-[10px] font-semibold text-red-700 border-red-200"
                        >
                          Decline
                        </Button>
                      </>
                    )}
                    {(isOpen || isProgress) && (
                      <Button
                        variant="outline"
                        onClick={() => handleOpenEdit(req.id)}
                        className="py-1 px-2.5 text-[10px] font-semibold text-slate-700 border-slate-200"
                      >
                        Edit
                      </Button>
                    )}
                    {isOpen && !reviewAction(req) && (
                      <Button
                        variant="outline"
                        onClick={() => handleOpenAssign(req.id)}
                        className="py-1 px-2.5 text-[10px] font-semibold text-slate-700 border-slate-200"
                      >
                        Assign
                      </Button>
                    )}
                    {isProgress && (
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          onClick={() => handleOpenAssign(req.id)}
                          className="py-1 px-2.5 text-[10px] font-semibold text-slate-700 border-slate-200"
                        >
                          Reassign Staff
                        </Button>
                        <Button
                          onClick={() => handleMarkComplete(req.id)}
                          className="py-1 px-2.5 text-[10px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white"
                        >
                          Complete
                        </Button>
                      </div>
                    )}
                    {req.status === "Completed" && <span className="text-[10px] text-slate-400">✓ Done</span>}
                    {req.status === "Cancelled" && <span className="text-[10px] text-slate-400">Declined</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
        )}
      </div>

      {/* Drawer: Create New Guest Request */}
      <Drawer open={createOpen} onClose={() => setCreateOpen(false)} title="Create Guest Request">
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Room" required>
              <SelectInput
                value={selectedRoomId}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  setSelectedRoomId(e.target.value)
                }
                disabled={loadingRooms}
              >
                <option value="">
                  {loadingRooms ? "Loading checked-in rooms…" : "Select room…"}
                </option>
                {!loadingRooms && checkedInRooms.length === 0 && (
                  <option value="" disabled>
                    No checked-in rooms
                  </option>
                )}
                {checkedInRooms.map((r) => {
                  const booking = roomBookings.get(r.id);
                  return (
                    <option key={r.id} value={r.id}>
                      {r.roomNo} — {r.roomType ?? "Room"}
                      {booking?.guestName ? ` (${booking.guestName})` : ""}
                    </option>
                  );
                })}
              </SelectInput>
            </FormField>
            <FormField label="Guest Name">
              <TextInput
                value={guestName}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setGuestName(e.target.value)
                }
                placeholder={loadingRooms ? "Loading…" : "Guest name"}
              />
            </FormField>
          </div>

          {roomBooking && (
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={linkBooking}
                onChange={(e) => setLinkBooking(e.target.checked)}
                className="rounded border-slate-300"
              />
              Link to booking {roomBooking.bookingNo ?? roomBooking.id}
              {roomBooking.status ? ` (${roomBooking.status})` : ""}
            </label>
          )}

          <FormField label="Item Requested" required>
            <SelectInput value={selectedItem} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedItem(e.target.value)}>
              {REQUEST_ITEMS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Priority">
            <SelectInput value={priority} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPriority(e.target.value as any)}>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </SelectInput>
          </FormField>

          <FormField label="Remarks / Quantity">
            <TextAreaInput
              placeholder="e.g. Needs 4 bottles. Guest requests fast service."
              value={remarks}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setRemarks(e.target.value)}
            />
          </FormField>

          {/* Assignment Selection inside Create Drawer */}
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <span className="text-[10px] text-slate-400 font-extrabold uppercase block tracking-wider">Assignment</span>
            
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={assignmentMode === "Auto" ? "primary" : "outline"}
                onClick={() => {
                  setAssignmentMode("Auto");
                  if (recommendedStaffObj) {
                    setChosenStaff(recommendedStaffObj.name);
                  }
                }}
                className="text-xs font-semibold py-1.5 h-8.5"
              >
                Auto Assign
              </Button>
              <Button
                type="button"
                variant={assignmentMode === "Manual" ? "primary" : "outline"}
                onClick={() => setAssignmentMode("Manual")}
                className="text-xs font-semibold py-1.5 h-8.5"
              >
                Choose Manually
              </Button>
            </div>

            {assignmentMode === "Auto" ? (
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/20 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Recommended Staff</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-extrabold text-emerald-800 uppercase">
                    Auto Assigned
                  </span>
                </div>
                {recommendedStaffObj ? (
                  <div className="space-y-1.5 text-xs">
                    <p className="font-bold text-slate-800 text-sm">{recommendedStaffObj.name}</p>
                    <div className="flex items-center gap-4 text-slate-500 font-semibold">
                      <span><strong>Floor:</strong> {recommendedStaffObj.currentFloor || "—"}</span>
                      <span><strong>Active Tasks:</strong> {recommendedStaffObj.activeTaskCount || 0}</span>
                    </div>
                    <span className="text-[10px] text-emerald-700 font-bold block mt-1">
                      ✓ Recommended based on workload and floor.
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400 font-medium">No housekeepers available.</span>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Select Housekeeper (Sorted by Rank)</label>
                <select
                  value={chosenStaff}
                  onChange={(e) => setChosenStaff(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 font-semibold"
                >
                  <option value="">Select Staff...</option>
                  {sortedStaffList.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name} (Floor: {s.currentFloor || "—"} | Tasks: {s.activeTaskCount || 0} | Last: {formatTimeAgo(s.lastAssignedTime)})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <Button
            onClick={handleSaveRequest}
            disabled={!chosenStaff || !selectedRoomId.trim()}
            className="w-full bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center gap-1 h-10 text-sm font-semibold rounded-lg mt-4"
          >
            Create Work Request
          </Button>
        </div>
      </Drawer>

      {/* Drawer: Request Details / Edit */}
      <Drawer
        open={detailOpen}
        onClose={handleCloseDetail}
        title={detailEditMode ? "Edit Guest Request" : "Guest Request Details"}
      >
        {detailRequest && (
          <div className="space-y-4">
            {!detailEditMode ? (
              <>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400">Request ID</span>
                      <p className="font-semibold text-slate-800">{detailRequest.id}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400">Status</span>
                      <p className="font-semibold text-slate-800">{detailRequest.status}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400">Room</span>
                      <p className="font-semibold text-slate-800">{detailRequest.room}</p>
                    </div>
                    {(detailRequest.requestType || detailRequest.fromGuestQr) && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400">Type</span>
                        <p className="font-semibold text-slate-800">
                          {formatGuestRequestTypeLabel(detailRequest.requestType)}
                          {detailRequest.fromGuestQr ? " · Guest QR" : ""}
                        </p>
                      </div>
                    )}
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400">Guest</span>
                      <p className="font-semibold text-slate-800">{detailRequest.guest}</p>
                    </div>
                    {detailRequest.bookingNo && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400">Booking</span>
                        <p className="font-semibold text-slate-800">{detailRequest.bookingNo}</p>
                      </div>
                    )}
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400">Priority</span>
                      <p className="font-semibold text-slate-800">{detailRequest.priority}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400">Assigned Staff</span>
                      <p className="font-semibold text-slate-800">{detailRequest.assignedStaff || "—"}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400">Logged At</span>
                      <p className="font-semibold text-slate-800">{formatDisplayDate(detailRequest)}</p>
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400">Request Details</span>
                    <p className="mt-1 font-medium text-slate-700">{detailRequest.issue}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {reviewAction(detailRequest) && (
                    <>
                      <Button
                        onClick={() => {
                          handleCloseDetail();
                          openReview(detailRequest);
                        }}
                        className="bg-emerald-700 hover:bg-emerald-800 text-white"
                      >
                        {reviewAction(detailRequest) === "laundry"
                          ? "Create laundry job"
                          : "Create cleaning task"}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          handleCloseDetail();
                          openDecline(detailRequest);
                        }}
                        className="text-red-700 border-red-200"
                      >
                        Decline
                      </Button>
                    </>
                  )}
                  {(detailRequest.status === "Open" || detailRequest.status === "In Progress") && (
                    <Button
                      variant="outline"
                      onClick={handleStartEdit}
                      className="flex items-center gap-1.5"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit Request
                    </Button>
                  )}
                  {detailRequest.status === "Open" && !reviewAction(detailRequest) && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        handleCloseDetail();
                        handleOpenAssign(detailRequest.id);
                      }}
                    >
                      Assign Staff
                    </Button>
                  )}
                  {detailRequest.status === "In Progress" && (
                    <>
                      <Button
                        variant="outline"
                        onClick={() => {
                          handleCloseDetail();
                          handleOpenAssign(detailRequest.id);
                        }}
                      >
                        Reassign
                      </Button>
                      <Button
                        onClick={() => {
                          handleMarkComplete(detailRequest.id);
                          handleCloseDetail();
                        }}
                        className="bg-emerald-700 hover:bg-emerald-800 text-white"
                      >
                        Mark Complete
                      </Button>
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                <FormField label="Request Details" required>
                  <TextAreaInput
                    value={editIssue}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                      setEditIssue(e.target.value)
                    }
                  />
                </FormField>
                <FormField label="Priority">
                  <SelectInput
                    value={editPriority}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                      setEditPriority(e.target.value as "Low" | "Medium" | "High")
                    }
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </SelectInput>
                </FormField>
                <FormField label="Remarks / Notes">
                  <TextAreaInput
                    value={editRemarks}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                      setEditRemarks(e.target.value)
                    }
                    placeholder="Optional notes"
                  />
                </FormField>
                <div className="flex gap-2 pt-2">
                  <Button
                    onClick={handleSaveEdit}
                    disabled={!editIssue.trim()}
                    className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white"
                  >
                    Save Changes
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setDetailEditMode(false)}
                    className="flex-1"
                  >
                    Cancel
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </Drawer>

      {/* Drawer: Assign Staff / Reassign Staff */}
      <Drawer
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title={selectedRequest?.assignedStaff && selectedRequest.assignedStaff !== "—" ? "Reassign Staff" : "Assign Housekeeper Task"}
      >
        {selectedRequest && (
          <div className="space-y-4">
            {/* Current Staff Block */}
            {selectedRequest.assignedStaff && selectedRequest.assignedStaff !== "—" && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Current Staff</span>
                <p className="font-bold text-slate-800">{selectedRequest.assignedStaff}</p>
              </div>
            )}

            {/* Assignment Mode selection */}
            <div className="space-y-2">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Assignment Mode</span>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={assignmentMode === "Auto" ? "primary" : "outline"}
                  onClick={() => {
                    setAssignmentMode("Auto");
                    if (selectedReqRecommendedStaff) {
                      setChosenStaff(selectedReqRecommendedStaff.name);
                    }
                  }}
                  className="text-xs font-semibold py-1.5 h-8.5"
                >
                  Auto Assign
                </Button>
                <Button
                  type="button"
                  variant={assignmentMode === "Manual" ? "primary" : "outline"}
                  onClick={() => setAssignmentMode("Manual")}
                  className="text-xs font-semibold py-1.5 h-8.5"
                >
                  Choose Manually
                </Button>
              </div>
            </div>

            {/* Recommended / Manual block */}
            {assignmentMode === "Auto" ? (
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/20 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Recommended Staff</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-extrabold text-emerald-800 uppercase">
                    Auto Assigned
                  </span>
                </div>
                {selectedReqRecommendedStaff ? (
                  <div className="space-y-1.5 text-xs">
                    <p className="font-bold text-slate-800 text-sm">{selectedReqRecommendedStaff.name}</p>
                    <div className="flex items-center gap-4 text-slate-500 font-semibold">
                      <span><strong>Floor:</strong> {selectedReqRecommendedStaff.currentFloor || "—"}</span>
                      <span><strong>Active Tasks:</strong> {selectedReqRecommendedStaff.activeTaskCount || 0}</span>
                    </div>
                    <span className="text-[10px] text-emerald-700 font-bold block mt-1">
                      ✓ Recommended based on workload and floor.
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400 font-medium">No housekeepers available.</span>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Select Housekeeper (Sorted by Rank)</label>
                <select
                  value={chosenStaff}
                  onChange={(e) => setChosenStaff(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 font-semibold"
                >
                  <option value="">Select Staff...</option>
                  {selectedReqSortedStaffList.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name} (Floor: {s.currentFloor || "—"} | Tasks: {s.activeTaskCount || 0} | Last: {formatTimeAgo(s.lastAssignedTime)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Reassign Reason (Only for Reassignments) */}
            {selectedRequest.assignedStaff && selectedRequest.assignedStaff !== "—" && (
              <FormField label="Reassignment Reason" required>
                <TextInput
                  placeholder="e.g. VIP Room or Shift Change"
                  value={reassignReason}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReassignReason(e.target.value)}
                />
              </FormField>
            )}

            {/* Assignment History Accordion/Section */}
            {selectedRequest.assignmentHistory && selectedRequest.assignmentHistory.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-white p-3 space-y-2 text-xs">
                <span className="text-[10px] text-slate-400 font-bold uppercase block border-b border-slate-50 pb-1">
                  Assignment History
                </span>
                <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
                  {selectedRequest.assignmentHistory.map((h, idx) => (
                    <div key={idx} className="border-b border-slate-50 last:border-b-0 pb-1.5 last:pb-0">
                      <div className="flex justify-between items-center text-[10px]">
                        <span className="font-bold text-slate-700">{h.action}</span>
                        <span className="text-slate-400 font-normal">{h.timestamp}</span>
                      </div>
                      <p className="text-[9px] text-slate-400 mt-0.5">
                        By {h.by} {h.reason && `• Reason: ${h.reason}`}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Button
              onClick={handleSaveAssignment}
              disabled={!chosenStaff}
              className="w-full bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center h-10 text-sm font-semibold rounded-lg mt-2"
            >
              {selectedRequest.assignedStaff && selectedRequest.assignedStaff !== "—" ? "Reassign Housekeeper" : "Assign Housekeeper"}
            </Button>
          </div>
        )}
      </Drawer>

      {/* Drawer: Guest QR cleaning → cleaning task */}
      <Drawer
        open={Boolean(cleaningFrom)}
        onClose={() => setCleaningFrom(null)}
        title={`Create cleaning task — ${cleaningFrom?.requestNumber ?? ""}`}
      >
        {cleaningFrom && (
          <CreateCleaningTaskForm
            key={cleaningFrom.id}
            foRooms={foRooms}
            sourceGuestRequest={cleaningFrom}
            lockRoom
            lockedRoomLabel={cleaningFrom.roomNo}
            onCreated={() => {
              setCleaningFrom(null);
              void refreshFromApi(["guestRequests", "rooms"]);
            }}
          />
        )}
      </Drawer>

      {/* Drawer: Guest QR laundry → laundry job */}
      <Drawer
        open={Boolean(laundryFrom)}
        onClose={() => setLaundryFrom(null)}
        title={`Create laundry job — ${laundryFrom?.id ?? ""}`}
      >
        {laundryFrom && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
              <p className="font-bold text-slate-800">
                Room {laundryFrom.room} · {laundryFrom.guest}
              </p>
              {laundryFrom.bookingNo && (
                <p className="text-[10px] text-slate-400">{laundryFrom.bookingNo}</p>
              )}
              <p className="mt-1 text-slate-600">{laundryFrom.issue}</p>
            </div>
            <FormField label="Service" required>
              <SelectInput
                value={laundryService}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setLaundryService(e.target.value)}
              >
                {LAUNDRY_SERVICES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Turnaround">
              <SelectInput
                value={laundryUrgency}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  setLaundryUrgency(e.target.value as "Normal" | "Express")
                }
              >
                <option value="Normal">Normal</option>
                <option value="Express">Express</option>
              </SelectInput>
            </FormField>
            <FormField label="Notes">
              <TextAreaInput
                value={laundryNotes}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setLaundryNotes(e.target.value)}
                placeholder="Optional notes for the laundry team"
              />
            </FormField>
            <p className="text-[11px] text-slate-500">
              Creates a laundry job in Collection status. Items and charges are added on the Laundry page.
            </p>
            {reviewError && <p className="text-xs font-semibold text-red-600">{reviewError}</p>}
            <Button
              onClick={() => void handleCreateLaundryJob()}
              disabled={reviewBusy}
              className="w-full bg-emerald-700 hover:bg-emerald-800 text-white h-10 text-sm font-semibold rounded-lg"
            >
              {reviewBusy ? "Creating…" : "Create laundry job"}
            </Button>
          </div>
        )}
      </Drawer>

      {/* Drawer: Decline guest QR request */}
      <Drawer
        open={Boolean(declineFrom)}
        onClose={() => setDeclineFrom(null)}
        title={`Decline request — ${declineFrom?.id ?? ""}`}
      >
        {declineFrom && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
              <p className="font-bold text-slate-800">
                Room {declineFrom.room} · {declineFrom.guest}
              </p>
              <p className="mt-1 text-slate-600">{declineFrom.issue}</p>
            </div>
            <FormField label="Reason">
              <TextAreaInput
                value={declineReason}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDeclineReason(e.target.value)}
                placeholder="e.g. Room already serviced today"
              />
            </FormField>
            {reviewError && <p className="text-xs font-semibold text-red-600">{reviewError}</p>}
            <button
              type="button"
              onClick={() => void handleDecline()}
              disabled={reviewBusy}
              className="w-full h-10 rounded-lg bg-red-600 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {reviewBusy ? "Declining…" : "Decline request"}
            </button>
          </div>
        )}
      </Drawer>
    </div>
  );
}

function RequestTags({ req }: { req: HousekeepingRequest }) {
  if (!req.fromGuestQr && !req.requestType) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {req.fromGuestQr && (
        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[9px] font-bold uppercase text-indigo-700">
          Guest QR
        </span>
      )}
      {req.requestType && (
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold uppercase text-slate-600">
          {formatGuestRequestTypeLabel(req.requestType)}
        </span>
      )}
    </div>
  );
}
