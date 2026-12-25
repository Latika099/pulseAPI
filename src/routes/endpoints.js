const express = require('express');
const mongoose = require('mongoose');
const Endpoint = require('../models/Endpoint');
const { parseTargetUrl } = require('../security/targetUrl');

const router = express.Router();
const allowedFields = new Set(['name', 'url', 'enabled']);

function validId(id) {
  return mongoose.isValidObjectId(id);
}

function validateEndpointInput(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Request body must be a JSON object';
  }

  const keys = Object.keys(body);
  const unknown = keys.find((key) => !allowedFields.has(key));
  if (unknown) return `Unknown field: ${unknown}`;
  if (keys.length === 0) return 'At least one field is required';

  if (!partial && (!Object.hasOwn(body, 'name') || !Object.hasOwn(body, 'url'))) {
    return 'name and url are required';
  }
  if (Object.hasOwn(body, 'name') && (typeof body.name !== 'string' || !body.name.trim())) {
    return 'name must be a non-empty string';
  }
  if (Object.hasOwn(body, 'name') && body.name.trim().length > 120) {
    return 'name must be 120 characters or fewer';
  }
  if (Object.hasOwn(body, 'url')) {
    if (typeof body.url !== 'string' || body.url.trim().length > 2048) {
      return 'url must be a string of at most 2048 characters';
    }
    try {
      parseTargetUrl(body.url.trim());
    } catch (error) {
      return error.message;
    }
  }
  if (Object.hasOwn(body, 'enabled') && typeof body.enabled !== 'boolean') {
    return 'enabled must be a boolean';
  }
  return null;
}

function pagination(query) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return null;
  }
  return { page, limit, skip: (page - 1) * limit };
}

router.post('/', async (req, res, next) => {
  const validationError = validateEndpointInput(req.body);
  if (validationError) return res.status(400).json({ error: validationError });

  try {
    const endpoint = await Endpoint.create({
      name: req.body.name.trim(),
      url: req.body.url.trim(),
      ...(req.body.enabled === undefined ? {} : { enabled: req.body.enabled }),
    });
    return res.status(201).json({ data: endpoint });
  } catch (error) {
    return next(error);
  }
});

router.get('/', async (req, res, next) => {
  const pageInfo = pagination(req.query);
  if (!pageInfo) return res.status(400).json({ error: 'page must be positive and limit must be between 1 and 100' });

  try {
    const [data, total] = await Promise.all([
      Endpoint.find().sort({ createdAt: -1 }).skip(pageInfo.skip).limit(pageInfo.limit),
      Endpoint.countDocuments(),
    ]);
    return res.json({ data, pagination: { page: pageInfo.page, limit: pageInfo.limit, total } });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid endpoint id' });
  try {
    const endpoint = await Endpoint.findById(req.params.id);
    if (!endpoint) return res.status(404).json({ error: 'Endpoint not found' });
    return res.json({ data: endpoint });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id', async (req, res, next) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid endpoint id' });
  const validationError = validateEndpointInput(req.body, { partial: true });
  if (validationError) return res.status(400).json({ error: validationError });

  const update = { ...req.body };
  if (typeof update.name === 'string') update.name = update.name.trim();
  if (typeof update.url === 'string') update.url = update.url.trim();
  try {
    const endpoint = await Endpoint.findByIdAndUpdate(req.params.id, update, {
      new: true,
      runValidators: true,
    });
    if (!endpoint) return res.status(404).json({ error: 'Endpoint not found' });
    return res.json({ data: endpoint });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid endpoint id' });
  try {
    const endpoint = await Endpoint.findByIdAndDelete(req.params.id);
    if (!endpoint) return res.status(404).json({ error: 'Endpoint not found' });
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
module.exports.validateEndpointInput = validateEndpointInput;
