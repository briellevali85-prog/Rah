
const getCountry = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const isCrossBorderShipment = (shipment) => {
  const originCountry =
    shipment.route?.origin?.country || shipment.sender?.country;

  const destinationCountry =
    shipment.route?.destination?.country || shipment.recipient?.country;

  if (!originCountry || !destinationCountry) {
    return false;
  }

  return getCountry(originCountry) !== getCountry(destinationCountry);
};

const guidance = (
  action,
  title,
  description,
  responsibleTeam,
  nextStatuses = []
) => ({
  action,
  title,
  description,
  responsibleTeam,
  nextStatuses,
  blocked: false
});

const blockedGuidance = (title, description) => ({
  action: null,
  title,
  description,
  responsibleTeam: null,
  nextStatuses: [],
  blocked: true
});

const getShipmentGuidance = (shipment) => {
  const { status, bookingStatus, service } = shipment;
  const crossBorder = isCrossBorderShipment(shipment);

  // Booking decisions take priority over physical processing.
  if (bookingStatus === "pending_review") {
    return guidance(
      "review_booking",
      "Review shipment booking",
      "Check the shipment details and approve, reject, or request further information.",
      "Booking operations",
      ["approve", "reject"]
    );
  }

  if (bookingStatus === "rejected") {
    return blockedGuidance(
      "Booking rejected",
      "This booking was rejected. No further shipment processing is permitted."
    );
  }

  switch (status) {
    case "pending":
      return guidance(
        "confirm_shipment",
        "Confirm shipment",
        "Review the shipment information and confirm that it is ready for operational processing.",
        "Booking operations",
        ["confirmed", "cancelled", "on_hold"]
      );

    case "confirmed":
      return guidance(
        "schedule_pickup",
        "Schedule package pickup",
        "Assign a pickup team or rider and arrange collection from the sender.",
        "Pickup operations",
        ["picked_up", "on_hold", "cancelled"]
      );

    case "picked_up":
      return guidance(
        "dispatch_shipment",
        "Process and dispatch package",
        "Confirm collection and move the package into the appropriate RIHLA facility or transit process.",
        "Origin operations",
        ["in_transit", "on_hold"]
      );

    case "in_transit":
      return guidance(
        "record_transit_checkpoint",
        "Record next transit checkpoint",
        crossBorder
          ? "Monitor the international movement and record the next confirmed facility, carrier handoff, or customs event when it occurs."
          : "Record the next confirmed facility arrival, transfer, or destination movement.",
        "Transit operations",
        crossBorder
          ? ["customs_clearance", "out_for_delivery", "on_hold"]
          : ["out_for_delivery", "on_hold"]
      );

    case "customs_clearance":
      return guidance(
        "update_customs_clearance",
        "Update customs clearance",
        "Check the customs status and record the confirmed clearance outcome or any outstanding documentation requirement.",
        "Customs operations",
        ["in_transit", "on_hold"]
      );

    case "out_for_delivery":
      return guidance(
        "complete_delivery",
        "Complete final delivery",
        "Confirm successful delivery with proof of delivery, or record an unsuccessful delivery attempt.",
        "Destination delivery operations",
        ["delivered", "failed_delivery", "on_hold"]
      );

    case "failed_delivery":
      return guidance(
        "arrange_redelivery",
        "Arrange another delivery attempt",
        "Review the failed delivery reason and arrange redelivery or place the shipment on hold if necessary.",
        "Destination delivery operations",
        ["out_for_delivery", "on_hold"]
      );

    case "on_hold":
      return guidance(
        "resolve_shipment_hold",
        "Resolve shipment hold",
        "Review the hold reason, resolve the outstanding issue, and select the appropriate next shipment status.",
        "Operations",
        [
          "confirmed",
          "picked_up",
          "in_transit",
          "customs_clearance",
          "out_for_delivery",
          "cancelled"
        ]
      );

    case "delivered":
      return blockedGuidance(
        "Shipment delivered",
        "Delivery is complete. No further shipment processing is required."
      );

    case "cancelled":
      return blockedGuidance(
        "Shipment cancelled",
        "This shipment has been cancelled and cannot continue through the normal workflow."
      );

    default:
      return blockedGuidance(
        "Manual review required",
        "The shipment status is not recognized. Please review it before taking further action."
      );
  }
};

export {
  getShipmentGuidance,
  isCrossBorderShipment
};
