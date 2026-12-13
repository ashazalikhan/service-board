const router = require('express').Router();
const { Service, Incident, IncidentUpdate } = require('../models');
const { serviceHealth } = require('../domain/health');
const { buildDailyMetrics } = require('../domain/dailyMetrics');
const asyncHandler = require('../util/asyncHandler');

function servicePublicFields(service, color) {
  return {
    _id: service._id,
    name: service.name,
    slug: service.slug,
    description: service.description,
    createdAt: service.createdAt,
    updatedAt: service.updatedAt,
    color,
  };
}

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const services = await Service.find().sort({ name: 1 }).lean();
    const serviceIds = services.map((s) => s._id);

    const allIncidents = await Incident.find({
      service: { $in: serviceIds },
    }).lean();

    const incidentsByService = new Map();
    for (const incident of allIncidents) {
      const key = String(incident.service);
      if (!incidentsByService.has(key)) {
        incidentsByService.set(key, []);
      }
      incidentsByService.get(key).push(incident);
    }

    const servicesPayload = services.map((service) => {
      const incidents = incidentsByService.get(String(service._id)) || [];
      const color = serviceHealth(incidents);
      return servicePublicFields(service, color);
    });

    const recentIncidents = await Incident.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const recentIds = recentIncidents.map((i) => i._id);
    const updates = await IncidentUpdate.find({ incident: { $in: recentIds } })
      .sort({ createdAt: 1 })
      .lean();

    const updatesByIncident = new Map();
    for (const update of updates) {
      const key = String(update.incident);
      if (!updatesByIncident.has(key)) {
        updatesByIncident.set(key, []);
      }
      updatesByIncident.get(key).push({
        note: update.note,
        createdAt: update.createdAt,
        author: update.author,
      });
    }

    const serviceById = new Map(services.map((s) => [String(s._id), s]));

    const incidentsPayload = recentIncidents.map((incident) => {
      const service = serviceById.get(String(incident.service));

      return {
        _id: incident._id,
        serviceId: service ? service._id : incident.service,
        serviceName: service ? service.name : incident.serviceName,
        title: incident.title,
        severity: incident.severity,
        status: incident.status,
        createdAt: incident.createdAt,
        resolvedAt: incident.resolvedAt,
        updates: updatesByIncident.get(String(incident._id)) || [],
      };
    });

    const metrics = buildDailyMetrics(allIncidents);

    res.json({
      services: servicesPayload,
      incidents: incidentsPayload,
      metrics,
    });
  })
);

module.exports = router;