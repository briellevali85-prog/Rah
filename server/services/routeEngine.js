import Hub from "../models/Hub.js";
import TransportConnection from "../models/TransportConnection.js";
import RoutePlan from "../models/RoutePlan.js";
import Shipment from "../models/Shipment.js";

/**
 * RIHLA Route Engine
 * Calculates optimal routes through the hub network based on shipment requirements
 */

const SERVICE_HUB_CAPABILITY_MAP = {
  domestic: ["domestic"],
  international: ["international"],
  express: ["express", "air_cargo"],
  same_day: ["express", "air_cargo"],
  business: ["business", "international", "domestic"]
};

const TRANSPORT_MODE_PRIORITY = {
  air: 1,
  sea: 2,
  road: 3,
  rail: 4,
  multimodal: 5
};

class RouteEngine {
  /**
   * Find the best route for a shipment
   * @param {Object} params - Shipment parameters
   * @returns {Object} Route plan with legs
   */
  async findRoute(params) {
    const {
      originCity,
      originCountry,
      destinationCity,
      destinationCountry,
      service,
      shipmentType,
      cargoDetails = {}
    } = params;

    // 1. Find origin and destination hubs
    const originHubs = await this.findEligibleHubs(originCity, originCountry, service, "outbound");
    const destinationHubs = await this.findEligibleHubs(destinationCity, destinationCountry, service, "inbound");

    if (originHubs.length === 0) {
      throw new Error(`No eligible origin hubs found for ${originCity}, ${originCountry}`);
    }
    if (destinationHubs.length === 0) {
      throw new Error(`No eligible destination hubs found for ${destinationCity}, ${destinationCountry}`);
    }

    // 2. Build network graph from active connections
    const graph = await this.buildNetworkGraph(service, cargoDetails);

    // 3. Find optimal paths from each origin hub to each destination hub
    const routes = [];
    for (const originHub of originHubs) {
      for (const destHub of destinationHubs) {
        const path = await this.findShortestPath(graph, originHub.code, destHub.code, service, cargoDetails);
        if (path) {
          routes.push({
            originHub: originHub.code,
            destinationHub: destHub.code,
            legs: path.legs,
            totalScore: path.score,
            totalTransitHours: path.totalTransitHours,
            totalTransitDays: path.totalTransitDays
          });
        }
      }
    }

    if (routes.length === 0) {
      throw new Error("No valid route found between origin and destination");
    }

    // 4. Sort by score (lower is better) and return best route
    routes.sort((a, b) => a.totalScore - b.totalScore);
    return routes[0];
  }

  /**
   * Find eligible hubs for a city/country and service
   */
  async findEligibleHubs(city, country, service, direction) {
    // Treat the typed city and country as plain text, not as a pattern.
    const exact = (text) => new RegExp(`^${String(text).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    const requiredCapabilities = SERVICE_HUB_CAPABILITY_MAP[service] || ["domestic"];
    
    const query = {
      city: { $regex: exact(city) },
      country: { $regex: exact(country) },
      operationalStatus: "active",
      capabilities: { $in: requiredCapabilities }
    };

    if (direction === "outbound") {
      query.acceptsOutbound = true;
    } else if (direction === "inbound") {
      query.acceptsInbound = true;
    }

    return Hub.find(query).sort({ role: 1 }).lean();
  }

  /**
   * Build network graph from active transport connections
   */
  async buildNetworkGraph(service, cargoDetails) {
    const connections = await TransportConnection.find({
      operationalStatus: "active",
      supportedServices: service,
      cargoCapabilities: { $in: this.getCargoCapabilities(cargoDetails) }
    }).lean();

    const graph = new Map();
    
    for (const conn of connections) {
      if (!graph.has(conn.fromHub)) {
        graph.set(conn.fromHub, []);
      }
      graph.get(conn.fromHub).push({
        to: conn.toHub,
        connection: conn,
        weight: this.calculateConnectionWeight(conn, cargoDetails)
      });
    }

    return graph;
  }

  /**
   * Get cargo capabilities from shipment details
   */
  getCargoCapabilities(cargoDetails) {
    const capabilities = ["parcel"];
    
    if (cargoDetails.isBulk) capabilities.push("bulk_goods");
    if (cargoDetails.isDocuments) capabilities.push("documents");
    if (cargoDetails.isHazardous) capabilities.push("hazardous");
    if (cargoDetails.isPerishable) capabilities.push("perishable");
    if (cargoDetails.isOversized) capabilities.push("oversized");
    if (cargoDetails.isHighValue) capabilities.push("high_value");
    if (cargoDetails.hasLiveAnimals) capabilities.push("live_animals");
    
    return capabilities;
  }

  /**
   * Calculate connection weight for pathfinding
   */
  calculateConnectionWeight(connection, cargoDetails) {
    let weight = 0;

    // Base weight from transit time
    if (connection.transitEstimates?.typicalHours) {
      weight += connection.transitEstimates.typicalHours * 10;
    } else if (connection.estimatedTransitHours) {
      weight += connection.estimatedTransitHours * 10;
    } else {
      weight += 100; // Default penalty for unknown transit time
    }

    // Transport mode priority
    weight += (TRANSPORT_MODE_PRIORITY[connection.transportMode] || 5) * 50;

    // Cost factor (if available)
    if (connection.costInformation?.baseRate) {
      weight += connection.costInformation.baseRate * 0.1;
    }

    // Reliability factor (active connections preferred)
    if (connection.operationalStatus !== "active") {
      weight += 500;
    }

    return weight;
  }

  /**
   * Find shortest path using Dijkstra's algorithm
   */
  async findShortestPath(graph, start, end, service, cargoDetails) {
    const distances = new Map();
    const previous = new Map();
    const visited = new Set();
    const queue = [];

    // Initialize distances
    for (const node of graph.keys()) {
      distances.set(node, Infinity);
    }
    distances.set(start, 0);
    queue.push({ node: start, distance: 0 });

    while (queue.length > 0) {
      // Find node with minimum distance
      queue.sort((a, b) => a.distance - b.distance);
      const { node: current, distance: currentDist } = queue.shift();

      if (visited.has(current)) continue;
      visited.add(current);

      if (current === end) break;

      const neighbors = graph.get(current) || [];
      for (const neighbor of neighbors) {
        if (visited.has(neighbor.to)) continue;

        const newDist = currentDist + neighbor.weight;
        // Hubs with no outgoing connections are not in the map yet.
        if (newDist < (distances.get(neighbor.to) ?? Infinity)) {
          distances.set(neighbor.to, newDist);
          previous.set(neighbor.to, { node: current, connection: neighbor.connection });
          queue.push({ node: neighbor.to, distance: newDist });
        }
      }
    }

    // Reconstruct path
    if (start !== end && !previous.has(end)) {
      return null;
    }

    const legs = [];
    let current = end;
    let sequence = 0;

    while (current !== start) {
      const prev = previous.get(current);
      if (!prev) break;

      legs.unshift({
        sequence: ++sequence,
        fromHub: prev.node,
        toHub: current,
        transportMode: prev.connection.transportMode,
        transportConnection: prev.connection._id,
        estimatedTransitHours: prev.connection.transitEstimates?.typicalHours || prev.connection.estimatedTransitHours,
        transportProvider: prev.connection.provider,
        status: "planned"
      });

      current = prev.node;
    }

    // Legs were built from the end, so number them from the start now.
    legs.forEach((leg, index) => { leg.sequence = index + 1; });

    return {
      legs,
      score: distances.get(end),
      totalTransitHours: legs.reduce((sum, leg) => sum + (leg.estimatedTransitHours || 0), 0),
      totalTransitDays: Math.ceil(legs.reduce((sum, leg) => sum + (leg.estimatedTransitHours || 0), 0) / 24)
    };
  }

  /**
   * Create a route plan for a shipment
   */
  async createRoutePlan(shipmentId, routeData) {
    const shipment = await Shipment.findById(shipmentId);
    if (!shipment) {
      throw new Error("Shipment not found");
    }

    const routePlan = new RoutePlan({
      shipment: shipmentId,
      originHub: routeData.originHub,
      destinationHub: routeData.destinationHub,
      legs: routeData.legs.map((leg, index) => ({
        ...leg,
        sequence: index + 1
      })),
      status: "planned",
      totalEstimatedTransitHours: routeData.totalTransitHours,
      estimatedDeparture: routeData.estimatedDeparture,
      estimatedArrival: routeData.estimatedArrival
    });

    await routePlan.save();
    return routePlan;
  }

  /**
   * Get route plan for a shipment
   */
  async getRoutePlan(shipmentId) {
    return RoutePlan.findOne({ shipment: shipmentId }).populate("legs.transportConnection");
  }

  /**
   * Update leg status
   */
  async updateLegStatus(routePlanId, legIndex, status, updates = {}) {
    const routePlan = await RoutePlan.findById(routePlanId);
    if (!routePlan) {
      throw new Error("Route plan not found");
    }

    if (legIndex < 0 || legIndex >= routePlan.legs.length) {
      throw new Error("Invalid leg index");
    }

    routePlan.legs[legIndex].status = status;
    Object.assign(routePlan.legs[legIndex], updates);

    // Update current leg index if this leg is completed
    if (status === "completed" && legIndex === routePlan.currentLegIndex) {
      routePlan.currentLegIndex = Math.min(legIndex + 1, routePlan.legs.length - 1);
    }

    // Update overall route plan status
    const allCompleted = routePlan.legs.every(leg => leg.status === "completed");
    const anyInProgress = routePlan.legs.some(leg => ["dispatched", "in_transit", "arrived"].includes(leg.status));
    
    if (allCompleted) {
      routePlan.status = "completed";
      routePlan.actualArrival = new Date();
    } else if (anyInProgress) {
      routePlan.status = "in_progress";
      if (!routePlan.actualDeparture) {
        routePlan.actualDeparture = new Date();
      }
    }

    await routePlan.save();
    return routePlan;
  }
}

export default new RouteEngine();