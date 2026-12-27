
import Shipment from "../models/Shipment.js";

// GET /api/shipments/overview
const getShipmentOverview = async (req, res, next) => {
  try {
    const total = await Shipment.countDocuments();

    const statusCounts = await Shipment.aggregate([
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 }
        }
      }
    ]);

    const counts = {};

    statusCounts.forEach(item => {
      counts[item._id] = item.count;
    });

    const pending = counts.pending || 0;
    const delivered = counts.delivered || 0;
    const cancelled = counts.cancelled || 0;

    const inTransit =
      (counts.picked_up || 0) +
      (counts.in_transit || 0) +
      (counts.customs_clearance || 0) +
      (counts.out_for_delivery || 0);

    res.status(200).json({
      success: true,
      overview: {
        totalShipments: total,
        pending,
        inTransit,
        delivered,
        cancelled,
        statusCounts: counts
      }
    });

  } catch (error) {
    next(error);
  }
};

// GET /api/shipments
const getAllShipments = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(req.query.limit) || 10)
    );

    const skip = (page - 1) * limit;

    const { status, search } = req.query;

    const filter = {};

    if (status && status !== "all") {
      filter.status = status;
    }

    if (search && search.trim()) {
      const safeSearch = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.trackingNumber = {
        $regex: safeSearch,
        $options: "i"
      };
    }

    const [shipments, total] = await Promise.all([
      Shipment.find(filter)
        .select(
          "trackingNumber service status route estimatedDelivery createdAt updatedAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Shipment.countDocuments(filter)
    ]);

    res.status(200).json({
      success: true,
      shipments,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    next(error);
  }
};

export {
  getShipmentOverview,
  getAllShipments
};
