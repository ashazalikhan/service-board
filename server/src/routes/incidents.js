const router = require('express').Router();
const { Service, Incident, IncidentUpdate } = require('../models');
const asyncHandler = require('../util/asyncHandler');
const { httpError } = require('../util/httpErrors');

const PATCHABLE_STATUSES = new Set(['investigating', 'identified', 'monitoring']);

async function findServiceBySlugOrId(ref) {
  if (!ref) return null;
  const bySlug = await Service.findOne({ slug: ref });
  if (bySlug) return bySlug;
  try {
    return await Service.findById(ref);
  } catch {
    return null;
  }
}

function incidentToJson(doc) {
  const incident = doc.toObject ? doc.toObject() : doc;
  return incident;
}

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { title, severity, service: serviceRef } = req.body || {};
    if (!title || !String(title).trim()) {
      throw httpError(400, 'title is required');
    }
    if (!severity) {
      throw httpError(400, 'severity is required');
    }
    if (!serviceRef) {
      throw httpError(400, 'service is required');
    }
    if (typeof serviceRef !== 'string') {
      throw httpError(400, 'service must be a string');
    }

    const service = await findServiceBySlugOrId(serviceRef);
    if (!service) {
      throw httpError(404, 'Service not found');
    }

    const incident = await Incident.create({
      title: String(title).trim(),
      severity,
      service: service._id,
      serviceName: service.name,
      createdBy: req.createdBy,
    });

    res.status(201).json({ incident: incidentToJson(incident) });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { service: serviceSlug } = req.query;
    if (!serviceSlug) {
      throw httpError(400, 'service query parameter is required');
    }
    if (typeof serviceSlug !== 'string') {
      throw httpError(400, 'service must be a string');
    }
    const service = await Service.findOne({ slug: serviceSlug });
    if (!service) {
      throw httpError(404, 'Service not found');
    }
    const incidents = await Incident.find({ service: service._id })
      .sort({ createdAt: -1 })
      .lean();

    const incidentIds = incidents.map((incident) => incident._id);
    const updates = await IncidentUpdate.find({ incident: { $in: incidentIds } })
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

    const incidentsPayload = incidents.map((incident) => ({
      ...incident,
      updates: updatesByIncident.get(String(incident._id)) || [],
    }));

    res.json({ incidents: incidentsPayload });
  })
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const { status } = req.body || {};
    if (status === undefined) {
      throw httpError(400, 'status is required');
    }
    if (Object.keys(req.body || {}).some((k) => k !== 'status')) {
      throw httpError(400, 'Only status can be updated');
    }
    if (status === 'resolved') {
      throw httpError(400, 'Use POST /api/incidents/:id/resolve to resolve an incident');
    }
    if (!PATCHABLE_STATUSES.has(status)) {
      throw httpError(400, 'Invalid status');
    }

    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      throw httpError(404, 'Incident not found');
    }
    if (incident.status === 'resolved') {
      throw httpError(400, 'Cannot change status of a resolved incident');
    }

    incident.status = status;
    await incident.save();
    res.json({ incident: incidentToJson(incident) });
  })
);

router.post(
  '/:id/resolve',
  asyncHandler(async (req, res) => {
    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      throw httpError(404, 'Incident not found');
    }
    if (incident.status === 'resolved') {
      res.json({ incident: incidentToJson(incident) });
      return;
    }

    incident.status = 'resolved';
    incident.resolvedAt = new Date();
    await incident.save();
    res.json({ incident: incidentToJson(incident) });
  })
);

router.post(
  '/:id/updates',
  asyncHandler(async (req, res) => {
    const { note } = req.body || {};
    if (!note || !String(note).trim()) {
      throw httpError(400, 'note is required');
    }

    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      throw httpError(404, 'Incident not found');
    }

    const update = await IncidentUpdate.create({
      incident: incident._id,
      note: String(note).trim(),
      author: req.createdBy,
    });

    res.status(201).json({ update });
  })
);

module.exports = router;