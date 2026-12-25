const express = require('express');
const mongoose = require('mongoose');
const MonitoringHistory = require('../models/MonitoringHistory');
const { runHealthChecks } = require('../services/healthChecks');

const router = express.Router();

router.post('/check', async (_req, res, next) => {
  try {
    const summary = await runHealthChecks();
    return res.json({ data: summary });
  } catch (error) {
    return next(error);
  }
});

router.get('/history', async (req, res, next) => {
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 20);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ error: 'page must be positive and limit must be between 1 and 100' });
  }

  const filter = {};
  if (req.query.endpointId !== undefined) {
    if (!mongoose.isValidObjectId(req.query.endpointId)) {
      return res.status(400).json({ error: 'Invalid endpointId' });
    }
    filter.endpoint = req.query.endpointId;
  }
  if (req.query.status !== undefined) {
    if (!['up', 'down'].includes(req.query.status)) {
      return res.status(400).json({ error: 'status must be up or down' });
    }
    filter.status = req.query.status;
  }

  try {
    const [data, total] = await Promise.all([
      MonitoringHistory.find(filter)
        .populate('endpoint', 'name url')
        .sort({ checkedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      MonitoringHistory.countDocuments(filter),
    ]);
    return res.json({ data, pagination: { page, limit, total } });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
