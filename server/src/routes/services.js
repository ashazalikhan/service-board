const router = require('express').Router();
const { Service } = require('../models');
const asyncHandler = require('../util/asyncHandler');
const { httpError } = require('../util/httpErrors');

const ALLOWED_PATCH = new Set(['name', 'description']);

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const services = await Service.find().sort({ name: 1 }).lean();
    res.json({ services });
  })
);

router.get(
  '/:slug',
  asyncHandler(async (req, res) => {
    const service = await Service.findOne({ slug: req.params.slug }).lean();
    if (!service) {
      throw httpError(404, 'Service not found');
    }
    res.json({ service });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name, description } = req.body || {};
    if (!name || !String(name).trim()) {
      throw httpError(400, 'name is required');
    }
    const service = await Service.create({
      name: String(name).trim(),
      description: description != null ? String(description) : '',
    });
    res.status(201).json({ service });
  })
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const updates = {};
    for (const key of Object.keys(req.body || {})) {
      if (!ALLOWED_PATCH.has(key)) {
        throw httpError(400, `Field "${key}" cannot be updated`);
      }
      updates[key] = req.body[key];
    }
    if (updates.name !== undefined && !String(updates.name).trim()) {
      throw httpError(400, 'name cannot be empty');
    }
    if (updates.name !== undefined) {
      updates.name = String(updates.name).trim();
    }
    if (updates.description !== undefined) {
      updates.description = String(updates.description);
    }

    const service = await Service.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!service) {
      throw httpError(404, 'Service not found');
    }
    res.json({ service });
  })
);

module.exports = router;