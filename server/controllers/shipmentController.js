import Shipment from "../models/Shipment.js";
import generateTrackingNumber from "../utils/generateTrackingNumber.js";
import { geocodeSafeDistrict } from "../services/geocodingService.js";
import { getShipmentGuidance } from "../services/shipmentWorkflow.js";
import { getPlannedRoute, getPlannedStops } from "../services/plannedRoute.js";
import { sendAutomaticNotification, sendOperationsAlert, sendTemplateNotification } from "../services/notificationService.js";
import { appendRouteTimelineEvent, setCurrentRouteHold } from "../services/routeTimelineService.js";
import { getShipmentJourney } from "../services/shipmentJourneyService.js";

const STATUS_NOTIFICATIONS = {
  confirmed: {
    subject: "Shipment confirmed",
    message: "Your shipment {trackingNumber} has been confirmed and is being prepared for collection."
  },
  picked_up: {
    subject: "Shipment picked up",
    message: "Your shipment {trackingNumber} has been collected and is on its way."
  },
  in_transit: {
    subject: "Shipment in transit",
    message: "Your shipment {trackingNumber} is in transit to its destination."
  },
  out_for_delivery: {
    subject: "Out for delivery",
    message: "Your shipment {trackingNumber} is out for delivery today."
  },
  delivered: {
    subject: "Shipment delivered",
    message: "Your shipment {trackingNumber} has been delivered."
  },
  failed_delivery: {
    subject: "Delivery attempt failed",
    message: "A delivery attempt for {trackingNumber} was unsuccessful. We will contact you to reschedule."
  },
  cancelled: null
};
const STATUS_NOTIFICATION_PREFERENCES = {
  confirmed: "shipmentConfirmed",
  picked_up: "collectionCompleted",
  in_transit: "shipmentMovement",
  customs_clearance: "customsProcessing",
  out_for_delivery: "outForDelivery",
  delivered: "delivered",
  failed_delivery: "deliveryException",
  cancelled: "accountChanges",
};

const STATUS_TRANSITIONS = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["picked_up", "cancelled"],
  picked_up: ["in_transit", "failed_delivery"],
  in_transit: [
    "customs_clearance",
    "out_for_delivery",
    "failed_delivery"
  ],
  customs_clearance: ["in_transit"],
  out_for_delivery: ["delivered", "failed_delivery"],
  failed_delivery: ["out_for_delivery"],
  on_hold: [],
  delivered: [],
  cancelled: []
};

const MILESTONE_STATUS_MAP = {
  shipment_confirmed: "confirmed",
  pickup_completed: "picked_up",
  origin_facility_arrival: "in_transit",
  facility_processed: "in_transit",
  facility_departure: "in_transit",
  transit_hub_arrival: "in_transit",
  international_dispatch: "in_transit",
  destination_country_arrival: "in_transit",
  customs_processing: "customs_clearance",
  customs_released: "in_transit",
  destination_facility_arrival: "in_transit",
  delivery_preparation: "in_transit",
  out_for_delivery: "out_for_delivery",
  delivery_attempted: "failed_delivery",
  delivered: "delivered",
  shipment_cancelled: "cancelled"
};

const TRACKING_EVENT_CODES = [
  ...Object.keys(MILESTONE_STATUS_MAP),
  "shipment_registered",
  "exception_placed",
  "exception_resolved",
  "return_initiated",
  "returned_to_sender"
];

const HOLD_CATEGORIES = [
  "customs",
  "payment",
  "documentation",
  "address",
  "delivery",
  "restricted_item",
  "operational",
  "other"
];

const HOLD_REASONS = [
  "customs_payment_required",
  "customs_documentation_required",
  "customs_inspection",
  "customs_release_pending",
  "outstanding_shipment_charges",
  "address_confirmation_required",
  "recipient_unavailable",
  "failed_delivery",
  "restricted_item_review",
  "operational_delay",
  "damaged_package_review",
  "missing_information",
  "other"
];

const RESPONSIBLE_PARTIES = [
  "customer",
  "operations",
  "customs",
  "delivery_team",
  "carrier",
  "recipient",
  "other"
];

const HOLD_RESOLUTION_STATUSES = [
  "open",
  "awaiting_customer",
  "awaiting_payment",
  "under_review"
];

const TERMINAL_STATUSES = ["delivered", "cancelled"];

const getActorId = req => req.user?.id || null;

const normalizeTrackingNumber = value =>
  value.trim().toUpperCase();

const addTrackingEvent = (
  shipment,
  {
    status,
    eventCode = null,
    title = "",
    description,
    location = "",
    mapDistrict = "",
    routePlan = null,
    routeStopSequence = null,
    source = "admin",
    createdBy = null
  }
) => {
  shipment.trackingHistory.push({
    status,
    eventCode,
    title,
    description,
    location,
    mapDistrict,
    routePlan,
    routeStopSequence,
    source,
    createdBy,
    timestamp: new Date()
  });
};

const addHoldHistory = (shipment, action, actor, notes = "") => {
  const hold = shipment.activeHold;

  shipment.holdHistory.push({
    action,
    category: hold.category,
    reason: hold.reason,
    description: hold.description,
    requiredAction: hold.requiredAction,
    responsibleParty: hold.responsibleParty,
    resolutionStatus: hold.resolutionStatus,
    notes,
    actor,
    timestamp: new Date()
  });
};

const getHoldValidationError = (data, requireAll = false) => {
  const requiredFields = [
    "category",
    "reason",
    "description",
    "requiredAction",
    "responsibleParty"
  ];

  if (requireAll) {
    for (const field of requiredFields) {
      if (
        typeof data[field] !== "string" ||
        !data[field].trim()
      ) {
        return `${field} is required.`;
      }
    }
  }

  if (
    data.category !== undefined &&
    !HOLD_CATEGORIES.includes(data.category)
  ) {
    return "Invalid hold category.";
  }

  if (
    data.reason !== undefined &&
    !HOLD_REASONS.includes(data.reason)
  ) {
    return "Invalid hold reason.";
  }

  if (
    data.responsibleParty !== undefined &&
    !RESPONSIBLE_PARTIES.includes(data.responsibleParty)
  ) {
    return "Invalid responsible party.";
  }

  if (
    data.resolutionStatus !== undefined &&
    !HOLD_RESOLUTION_STATUSES.includes(data.resolutionStatus)
  ) {
    return "Invalid hold resolution status.";
  }

  if (
    data.description !== undefined &&
    (
      typeof data.description !== "string" ||
      !data.description.trim() ||
      data.description.trim().length > 2000
    )
  ) {
    return "Description must contain between 1 and 2000 characters.";
  }

  if (
    data.requiredAction !== undefined &&
    (
      typeof data.requiredAction !== "string" ||
      !data.requiredAction.trim() ||
      data.requiredAction.trim().length > 1000
    )
  ) {
    return "Required action must contain between 1 and 1000 characters.";
  }

  if (
    data.internalNotes !== undefined &&
    (
      typeof data.internalNotes !== "string" ||
      data.internalNotes.length > 5000
    )
  ) {
    return "Internal notes cannot exceed 5000 characters.";
  }

  return null;
};

const validateCustomerMilestone = ({
  eventCode,
  title,
  description,
  location,
  mapDistrict,
  routePlanId,
  routeStopSequence
}) => {
  if (!TRACKING_EVENT_CODES.includes(eventCode)) {
    return "Please select a valid tracking milestone.";
  }

  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 120
  ) {
    return "Customer-facing title is required and cannot exceed 120 characters.";
  }

  if (
    typeof description !== "string" ||
    !description.trim() ||
    description.trim().length > 2000
  ) {
    return "Event description is required and cannot exceed 2000 characters.";
  }

  if (
    location !== undefined &&
    (
      typeof location !== "string" ||
      location.trim().length > 200
    )
  ) {
    return "Location cannot exceed 200 characters.";
  }

  if (
    mapDistrict !== undefined &&
    (
      typeof mapDistrict !== "string" ||
      mapDistrict.trim().length > 100
    )
  ) {
    return "Map district cannot exceed 100 characters.";
  }

  return null;
};

// CREATE A SHIPMENT
const createShipment = async (req, res, next) => {
  try {
    const { service, sender, recipient, parcel, route } = req.body;

    if (!service || !sender || !recipient || !parcel || !route) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required shipment information."
      });
    }

    let trackingNumber;
    let exists = true;

    while (exists) {
      trackingNumber = generateTrackingNumber();
      exists = await Shipment.exists({ trackingNumber });
    }

    const shipment = await Shipment.create({
      trackingNumber,
      service,
      sender,
      recipient,
      parcel,
      route,
      status: "pending",
      trackingHistory: [{
        status: "pending",
        eventCode: "shipment_registered",
        title: "Shipment registered",
        description: "Shipment information received.",
        location: `${route.origin.city}, ${route.origin.country}`,
        mapDistrict: route.origin.district || route.origin.city,
        source: "system"
      }]
    });

    return res.status(201).json({
      success: true,
      message: "Shipment created successfully.",
      shipment: {
        trackingNumber: shipment.trackingNumber,
        service: shipment.service,
        status: shipment.status,
        nextAction: getShipmentGuidance(shipment),
        createdAt: shipment.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
};

// PUBLIC SHIPMENT TRACKING
const trackShipment = async (req, res, next) => {
  try {
    const trackingNumber = normalizeTrackingNumber(
      req.params.trackingNumber
    );

    const shipment = await Shipment.findOne({ trackingNumber });

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "We couldn't find a shipment with that tracking number."
      });
    }

    const latestEvent =
      shipment.trackingHistory?.[
        shipment.trackingHistory.length - 1
      ];

    const customerStatus =
      latestEvent?.title || shipment.status;
    const originMapLocation = {
      district: shipment.route.origin.district || "",
      city: shipment.route.origin.city,
      country: shipment.route.origin.country,
    };
    const destinationMapLocation = {
      district: shipment.route.destination.district || "",
      city: shipment.route.destination.city,
      country: shipment.route.destination.country,
    };
    const plannedRoute = await getPlannedRoute(shipment);
    const journey = await getShipmentJourney(shipment);
    const currentStop = plannedRoute?.stops.find((stop) =>
      ["in_transit", "processing", "reached", "exception"].includes(stop.status)
    ) || [...(plannedRoute?.stops || [])].reverse().find((stop) => stop.status === "completed");
    const [originCoordinates, destinationCoordinates] = await Promise.all([
      geocodeSafeDistrict(originMapLocation),
      geocodeSafeDistrict(destinationMapLocation),
    ]);

    return res.status(200).json({
      success: true,
      shipment: {
        trackingNumber: shipment.trackingNumber,
        service: shipment.service,

        // Customer-facing status is the latest milestone title.
        status: customerStatus,
        onHold: Boolean(shipment.activeHold),
        activeHold: shipment.activeHold ? {
          category: shipment.activeHold.category,
          reason: shipment.activeHold.reason,
          description: shipment.activeHold.description,
          requiredAction: shipment.activeHold.requiredAction,
          responsibleParty: shipment.activeHold.responsibleParty,
          resolutionStatus: shipment.activeHold.resolutionStatus,
          placedAt: shipment.activeHold.placedAt,
        } : null,

        // This is safe to display as the current tracking update.
        currentUpdate: latestEvent
          ? {
              title: latestEvent.title || latestEvent.status,
              eventCode: latestEvent.eventCode || null,
              description: latestEvent.description,
              location: latestEvent.mapDistrict || "",
              timestamp: latestEvent.timestamp
            }
          : null,
        origin: {
          district: shipment.route.origin.district || "",
          city: shipment.route.origin.city,
          country: shipment.route.origin.country
        },
        destination: {
          district: shipment.route.destination.district || "",
          city: shipment.route.destination.city,
          country: shipment.route.destination.country
        },
        map: {
          journey,
          route: plannedRoute,
          stops: plannedRoute?.stops || [],
          origin: {
           district: shipment.route.origin.district || shipment.route.origin.city,
           city: shipment.route.origin.city,
           country: shipment.route.origin.country,
           coordinates: originCoordinates
          },
          current: {
           district: currentStop?.name || latestEvent?.mapDistrict || "",
           milestone: latestEvent?.title || shipment.status,
           timestamp: latestEvent?.timestamp || shipment.createdAt,
           coordinates: currentStop?.coordinates || null
          },
          destination: {
           district: shipment.route.destination.district || shipment.route.destination.city,
           city: shipment.route.destination.city,
           country: shipment.route.destination.country,
           coordinates: destinationCoordinates
          }
        },
        estimatedDelivery: shipment.estimatedDelivery,
        createdAt: shipment.createdAt,
        updatedAt: shipment.updatedAt,

        journey,
        trackingHistory: journey ? [] : shipment.trackingHistory.map(event => ({
          // Do not expose the internal operational status.
          status: event.title || event.status,
          eventCode: event.eventCode || null,
          title: event.title || "",
          description: event.description,
          location: event.mapDistrict || "",
          routePlan: event.routePlan || null,
          routeStopSequence: event.routeStopSequence || null,
          timestamp: event.timestamp
        }))
      }
    });
  } catch (error) {
    next(error);
  }
};

// PRIVATE OPERATIONS-ONLY SHIPMENT DETAILS
const getShipmentDetails = async (req, res, next) => {
  try {
    const trackingNumber = normalizeTrackingNumber(
      req.params.trackingNumber
    );

    const shipment = await Shipment.findOne({ trackingNumber })
      .populate("customer", "fullName email phone")
      .populate("activeHold.placedBy", "fullName email")
      .populate("activeHold.resolvedBy", "fullName email")
      .populate("holdHistory.actor", "fullName email");

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found."
      });
    }

    const activeRoute = await getPlannedRoute(shipment);
    return res.status(200).json({
      success: true,
      shipment: {
        ...shipment.toObject(),
        activeRoutePlanId: activeRoute?.id || null,
        plannedStops: activeRoute?.stops || [],
        routeSegments: activeRoute?.segments || [],
        nextAction: getShipmentGuidance(shipment)
      }
    });
  } catch (error) {
    next(error);
  }
};

// PUBLISH A MILESTONE AND UPDATE INTERNAL STATUS TOGETHER
const updateShipmentStatus = async (req, res, next) => {
  try {
    const trackingNumber = normalizeTrackingNumber(
      req.params.trackingNumber
    );

    const {
      eventCode,
      title,
      description,
      location,
      mapDistrict,
      routePlanId,
      routeStopSequence
    } = req.body;

    const validationError = validateCustomerMilestone({
      eventCode,
      title,
      description,
      location,
      mapDistrict,
      routePlanId,
      routeStopSequence
    });

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
        allowedEventCodes: Object.keys(MILESTONE_STATUS_MAP)
      });
    }

    // These events belong to the registration or hold workflows.
    if (
      [
        "shipment_registered",
        "exception_placed",
        "exception_resolved",
        "return_initiated",
        "returned_to_sender"
      ].includes(eventCode)
    ) {
      return res.status(400).json({
        success: false,
        message: "This milestone must be recorded through its dedicated shipment workflow."
      });
    }

    const shipment = await Shipment.findOne({ trackingNumber }).populate("customer", "fullName email phone notificationPreferences");

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found."
      });
    }

    if (
      shipment.bookingStatus === "pending_review" ||
      shipment.bookingStatus === "rejected"
    ) {
      return res.status(409).json({
        success: false,
        message: "This booking must be approved before shipment processing can continue.",
        bookingStatus: shipment.bookingStatus
      });
    }

    if (shipment.status === "on_hold" || shipment.activeHold) {
      return res.status(409).json({
        success: false,
        message: "This shipment has an active hold. Resolve the hold before publishing further progress."
      });
    }

    if (TERMINAL_STATUSES.includes(shipment.status)) {
      return res.status(409).json({
        success: false,
        message: "This shipment is closed. No further progress updates can be published."
      });
    }

    const activeRoute = await getPlannedRoute(shipment);
    let resolvedRoutePlanId = routePlanId || null;
    let resolvedRouteStopSequence = routeStopSequence ? Number(routeStopSequence) : null;
    let resolvedRouteStop = null;

    if (activeRoute) {
      if (resolvedRoutePlanId && String(resolvedRoutePlanId) !== String(activeRoute.id)) {
        return res.status(409).json({
          success: false,
          message: "The selected route is not the active confirmed route for this shipment. Refresh shipment details and try again."
        });
      }
      resolvedRoutePlanId = activeRoute.id;

      if (resolvedRouteStopSequence) {
        resolvedRouteStop = activeRoute.stops.find(
          (stop) => Number(stop.sequence) === resolvedRouteStopSequence
        ) || null;
        if (!resolvedRouteStop) {
          return res.status(400).json({
            success: false,
            message: "The selected location is not part of the confirmed shipment route."
          });
        }
      } else {
        const latestRouteEvent = [...(shipment.trackingHistory || [])]
          .reverse()
          .find((event) =>
            String(event.routePlan || "") === String(activeRoute.id)
            && Number.isInteger(Number(event.routeStopSequence))
          );
        resolvedRouteStop = latestRouteEvent
          ? activeRoute.stops.find(
              (stop) => Number(stop.sequence) === Number(latestRouteEvent.routeStopSequence)
            ) || null
          : null;
        resolvedRouteStop ||= activeRoute.stops.find((stop) =>
          ["processing", "reached", "current", "customs_hold", "on_hold", "exception"].includes(stop.status)
        ) || [...activeRoute.stops].reverse().find((stop) =>
          ["departed", "completed"].includes(stop.status)
        ) || activeRoute.stops[0] || null;
        resolvedRouteStopSequence = resolvedRouteStop?.sequence || null;
      }
    }

    const currentStatus = shipment.status;
    const nextStatus = MILESTONE_STATUS_MAP[eventCode];

    if (!nextStatus) {
      return res.status(400).json({
        success: false,
        message: "This milestone does not have a supported operational status transition."
      });
    }

    const allowedNextStatuses =
      STATUS_TRANSITIONS[currentStatus] || [];

    // Repeated milestones within the same operational phase are allowed.
    const isSameOperationalPhase = currentStatus === nextStatus;

    if (
      !isSameOperationalPhase &&
      !allowedNextStatuses.includes(nextStatus)
    ) {
      return res.status(409).json({
        success: false,
        message: `Cannot publish this milestone while the shipment is ${currentStatus.replaceAll("_", " ")}.`,
        currentStatus,
        requestedStatus: nextStatus,
        allowedNextStatuses
      });
    }

    // Enforce 1 initial attempt plus 3 retries (4 attempts total limit)
    if (eventCode === "delivery_attempted") {
      const currentAttempts = shipment.deliveryAttempts || 0;
      if (currentAttempts >= 4 && !req.body.overrideDeliveryLimit) {
        return res.status(409).json({
          success: false,
          message: "Maximum delivery attempt limit reached (4 attempts). Elevated authorization and explicit override flag are required to perform additional delivery attempts.",
          deliveryAttempts: currentAttempts,
          requiresOverride: true
        });
      }
      shipment.deliveryAttempts = currentAttempts + 1;
    }

    // Both changes are made to the same document before the single save.
    shipment.status = nextStatus;

    const eventDescription = description.trim();
    const eventTitle = title.trim();
    const eventPayload = {
      status: nextStatus,
      eventCode,
      title: eventTitle,
      description: eventDescription,
      location: resolvedRouteStop
        ? [resolvedRouteStop.name, resolvedRouteStop.city, resolvedRouteStop.country].filter(Boolean).join(", ")
        : location?.trim() || "",
      mapDistrict: resolvedRouteStop?.city || mapDistrict?.trim() || "",
      source: "admin",
      createdBy: getActorId(req),
      routePlan: resolvedRoutePlanId,
      routeStopSequence: resolvedRouteStopSequence
    };

    if (resolvedRoutePlanId && resolvedRouteStopSequence) {
      await appendRouteTimelineEvent(shipment, {
        routePlanId: resolvedRoutePlanId,
        routeStopSequence: resolvedRouteStopSequence,
        eventCode,
        title: eventTitle,
        description: eventDescription,
        source: "admin",
        createdBy: getActorId(req),
        location: eventPayload.location,
        mapDistrict: eventPayload.mapDistrict,
      });
    } else {
      addTrackingEvent(shipment, eventPayload);
    }

    await shipment.save();

    const dispatched = eventCode === "international_dispatch" ||
      (eventCode === "facility_departure" && resolvedRouteStopSequence === 1);
    const notification = dispatched
      ? { templateKey: "shipment_dispatched", subject: "Shipment dispatched", message: "Your shipment {trackingNumber} has officially begun its journey." }
      : STATUS_NOTIFICATIONS[shipment.status];
    if (notification && !isSameOperationalPhase && shipment.customer &&
      (!["in_transit", "customs_clearance", "cancelled"].includes(shipment.status) || dispatched)) {
      await sendAutomaticNotification(
        shipment.customer,
        `RIHLA: ${notification.subject} — ${shipment.trackingNumber}`,
        `Hello ${shipment.customer.fullName},\n\n${notification.message.replace("{trackingNumber}", shipment.trackingNumber)}\n\nTrack your shipment: ${process.env.CLIENT_URL}/track/${encodeURIComponent(shipment.trackingNumber)}\n\nRIHLA Global`,
        STATUS_NOTIFICATION_PREFERENCES[shipment.status],
        {
          templateKey: notification.templateKey || ({
            confirmed: "booking_confirmed",
            picked_up: "shipment_collected",
            out_for_delivery: "out_for_delivery",
            delivered: "shipment_delivered",
            failed_delivery: "delivery_attempted",
          })[shipment.status],
          eventId: `${eventCode}:${shipment.trackingNumber}:${shipment.trackingHistory.length}`,
          shipment: shipment._id,
          reference: shipment.trackingNumber,
          sender: "general",
          actionUrl: `${process.env.CLIENT_URL}/track/${encodeURIComponent(shipment.trackingNumber)}`,
          variables: {
            customerName: shipment.customer.fullName,
            trackingNumber: shipment.trackingNumber,
            message: notification.message.replace("{trackingNumber}", shipment.trackingNumber),
          },
        }
      );
    }

    const latestEvent =
      shipment.trackingHistory[
        shipment.trackingHistory.length - 1
      ];

    return res.status(200).json({
      success: true,
      message: "Shipment progress published successfully.",
      shipment: {
        trackingNumber: shipment.trackingNumber,
        previousStatus: currentStatus,
        currentStatus: shipment.status,
        customerStatus: latestEvent.title,
        nextAction: getShipmentGuidance(shipment),
        updatedAt: shipment.updatedAt,
        latestEvent
      }
    });
  } catch (error) {
    next(error);
  }
};

// PLACE A SHIPMENT ON HOLD
const placeShipmentOnHold = async (req, res, next) => {
  try {
    const trackingNumber = normalizeTrackingNumber(
      req.params.trackingNumber
    );

    const {
      category,
      reason,
      description,
      requiredAction,
      responsibleParty,
      resolutionStatus,
      internalNotes
    } = req.body;

    const validationError = getHoldValidationError(req.body, true);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError
      });
    }

    const shipment = await Shipment.findOne({ trackingNumber }).populate("customer", "fullName email phone notificationPreferences");

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found."
      });
    }

    if (
      shipment.bookingStatus === "pending_review" ||
      shipment.bookingStatus === "rejected"
    ) {
      return res.status(409).json({
        success: false,
        message: "This booking must be approved before it can enter shipment hold processing."
      });
    }

    if (TERMINAL_STATUSES.includes(shipment.status)) {
      return res.status(409).json({
        success: false,
        message: "A delivered or cancelled shipment cannot be placed on hold."
      });
    }

    if (shipment.status === "on_hold" || shipment.activeHold) {
      return res.status(409).json({
        success: false,
        message: "This shipment already has an active hold. Update the existing hold instead."
      });
    }

    const previousStatus = shipment.status;

    shipment.activeHold = {
      category,
      reason,
      description: description.trim(),
      requiredAction: requiredAction.trim(),
      responsibleParty,
      resolutionStatus: resolutionStatus || "open",
      previousStatus,
      internalNotes: internalNotes?.trim() || "",
      placedBy: getActorId(req),
      placedAt: new Date()
    };

    shipment.status = "on_hold";

    addHoldHistory(
      shipment,
      "placed",
      getActorId(req),
      internalNotes?.trim() || ""
    );

    const currentRoute = await setCurrentRouteHold(shipment, {
      active: true,
      title: "Shipment temporarily on hold",
      description: description.trim(),
      actor: getActorId(req),
    });
    shipment.activeHold.routePlan = currentRoute?.routePlan?._id || null;
    shipment.activeHold.routeStopSequence = currentRoute?.stop?.sequence || null;
    addTrackingEvent(shipment, {
      status: "on_hold",
      eventCode: "exception_placed",
      title: "Shipment temporarily on hold",
      description: "An operational issue is being addressed. Further updates will be provided as the shipment progresses.",
      source: "admin",
      createdBy: getActorId(req),
      routePlan: currentRoute?.routePlan?._id || null,
      routeStopSequence: currentRoute?.stop?.sequence || null,
    });

    await shipment.save();

    if (shipment.customer) {
      await sendTemplateNotification({
        eventKey: "shipment_hold",
        eventId: `hold:${shipment._id}:${shipment.activeHold.placedAt.toISOString()}`,
        recipient: shipment.customer.email,
        recipientUser: shipment.customer._id,
        shipment: shipment._id,
        reference: shipment.trackingNumber,
        category: "shipment",
        variables: {
          customerName: shipment.customer.fullName,
          trackingNumber: shipment.trackingNumber,
          holdReason: reason,
          requiredAction,
          actionUrl: `${process.env.CLIENT_URL}/track/${encodeURIComponent(shipment.trackingNumber)}`,
        },
      });
      await sendOperationsAlert({
        eventId: `hold-operations:${shipment._id}:${shipment.activeHold.placedAt.toISOString()}`,
        subject: `Shipment hold requires operations review — ${shipment.trackingNumber}`,
        message: `${shipment.trackingNumber} is on hold for ${category}. Required action: ${requiredAction}`,
        reference: shipment.trackingNumber,
        shipment: shipment._id,
        actionUrl: `${process.env.CLIENT_URL}/operations?shipment=${encodeURIComponent(shipment.trackingNumber)}`,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Shipment successfully placed on hold.",
      shipment: {
        trackingNumber: shipment.trackingNumber,
        status: shipment.status,
        activeHold: shipment.activeHold,
        nextAction: getShipmentGuidance(shipment)
      }
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE AN EXISTING SHIPMENT HOLD
const updateShipmentHold = async (req, res, next) => {
  try {
    const trackingNumber = normalizeTrackingNumber(
      req.params.trackingNumber
    );

    const shipment = await Shipment.findOne({ trackingNumber }).populate("customer", "fullName email phone notificationPreferences");

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found."
      });
    }

    if (shipment.status !== "on_hold" || !shipment.activeHold) {
      return res.status(409).json({
        success: false,
        message: "This shipment does not have an active hold."
      });
    }

    const allowedFields = [
      "category",
      "reason",
      "description",
      "requiredAction",
      "responsibleParty",
      "resolutionStatus",
      "internalNotes"
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one hold field to update."
      });
    }

    const validationError = getHoldValidationError(updates);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError
      });
    }

    for (const [field, value] of Object.entries(updates)) {
      shipment.activeHold[field] =
        typeof value === "string" &&
        ["description", "requiredAction", "internalNotes"].includes(field)
          ? value.trim()
          : value;
    }

    addHoldHistory(
      shipment,
      "updated",
      getActorId(req),
      "Internal shipment hold information updated."
    );

    // Hold administration changes are internal and do not create
    // a customer-facing tracking event.

    await shipment.save();

    return res.status(200).json({
      success: true,
      message: "Shipment hold updated successfully.",
      shipment: {
        trackingNumber: shipment.trackingNumber,
        status: shipment.status,
        activeHold: shipment.activeHold,
        nextAction: getShipmentGuidance(shipment)
      }
    });
  } catch (error) {
    next(error);
  }
};

// RESOLVE A HOLD AND PUBLISH THE CUSTOMER-FACING RELEASE MILESTONE
const resolveShipmentHold = async (req, res, next) => {
  try {
    const trackingNumber = normalizeTrackingNumber(
      req.params.trackingNumber
    );

    const {
      resolutionNotes,
      title,
      description,
      location
    } = req.body;

    if (
      typeof resolutionNotes !== "string" ||
      !resolutionNotes.trim() ||
      resolutionNotes.trim().length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: "Internal resolution notes are required and cannot exceed 2000 characters."
      });
    }

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 120
    ) {
      return res.status(400).json({
        success: false,
        message: "A customer-facing resolution title is required and cannot exceed 120 characters."
      });
    }

    if (
      typeof description !== "string" ||
      !description.trim() ||
      description.trim().length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: "A customer-facing resolution description is required and cannot exceed 2000 characters."
      });
    }

    if (
      location !== undefined &&
      (
        typeof location !== "string" ||
        location.trim().length > 200
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Location cannot exceed 200 characters."
      });
    }

    const shipment = await Shipment.findOne({ trackingNumber }).populate("customer", "fullName email phone notificationPreferences");

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found."
      });
    }

    if (shipment.status !== "on_hold" || !shipment.activeHold) {
      return res.status(409).json({
        success: false,
        message: "This shipment does not have an active hold."
      });
    }

    const previousStatus = shipment.activeHold.previousStatus;

    if (
      !previousStatus ||
      !STATUS_TRANSITIONS[previousStatus]
    ) {
      return res.status(409).json({
        success: false,
        message: "The previous shipment status cannot be restored. Manual review is required."
      });
    }

    const hold = shipment.activeHold;
    const actor = getActorId(req);
    const now = new Date();

    hold.resolutionStatus = "resolved";
    hold.resolvedBy = actor;
    hold.resolvedAt = now;
    hold.resolutionNotes = resolutionNotes.trim();

    addHoldHistory(
      shipment,
      "resolved",
      actor,
      resolutionNotes.trim()
    );

    shipment.status = previousStatus;
    shipment.activeHold = null;

    const currentRoute = await setCurrentRouteHold(shipment, {
      active: false,
      title: title.trim(),
      description: description.trim(),
      actor,
      routePlanId: hold.routePlan,
      routeStopSequence: hold.routeStopSequence,
    });
    addTrackingEvent(shipment, {
      status: previousStatus,
      eventCode: "exception_resolved",
      title: title.trim(),
      description: description.trim(),
      location: location?.trim() || "",
      source: "admin",
      createdBy: actor,
      routePlan: currentRoute?.routePlan?._id || null,
      routeStopSequence: currentRoute?.stop?.sequence || null,
    });

    if (hold.category === "customs") {
      const CustomsRecord = (await import("../models/CustomsRecord.js")).default;
      const customsRecord = await CustomsRecord.findOne({
        shipment: shipment._id,
        routePlan: currentRoute?.routePlan?._id || null,
        stopSequence: currentRoute?.stop?.sequence || null,
      });
      if (customsRecord) {
        customsRecord.status = "released";
        customsRecord.history.push({
          status: "released",
          notes: resolutionNotes.trim(),
          updatedBy: actor,
        });
        await customsRecord.save();
      }
    }

    await shipment.save();

    const latestEvent =
      shipment.trackingHistory[
        shipment.trackingHistory.length - 1
      ];

    return res.status(200).json({
      success: true,
      message: "Shipment hold resolved and customer tracking updated.",
      shipment: {
        trackingNumber: shipment.trackingNumber,
        previousStatus: "on_hold",
        currentStatus: shipment.status,
        customerStatus: latestEvent.title,
        nextAction: getShipmentGuidance(shipment),
        latestEvent
      }
    });
  } catch (error) {
    next(error);
  }
};

export {
  createShipment,
  trackShipment,
  getShipmentDetails,
  updateShipmentStatus,
  placeShipmentOnHold,
  updateShipmentHold,
  resolveShipmentHold
};