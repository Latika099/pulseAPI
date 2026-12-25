const express = require('express');
const apiRoutes = require('../shared/api-routes.json');
const endpointRoutes = require('./routes/endpoints');
const monitoringRoutes = require('./routes/monitoring');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.get(apiRoutes.health, (_req, res) => {
  res.json({ status: 'ok' });
});

app.use(apiRoutes.endpoints, endpointRoutes);
app.use(apiRoutes.monitoring, monitoringRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
