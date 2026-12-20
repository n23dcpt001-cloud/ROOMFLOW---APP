const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const authRoutes = require('./routes/auth.routes');
const propertyRoutes = require('./routes/property.routes');
const roomRoutes = require('./routes/room.routes');
const tenantRoutes = require('./routes/tenant.routes');
const { errorHandler } = require('./middlewares/error.middleware');

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'RoomFlow API is running' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/tenants', tenantRoutes);

// Chặng 2 & 3 sẽ gắn thêm tại đây:
// app.use('/api/contracts', contractRoutes);
// app.use('/api/utilities', utilityRoutes);
// app.use('/api/invoices', invoiceRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'API endpoint không tồn tại' });
});

// Global error handler (luôn đặt cuối cùng)
app.use(errorHandler);

module.exports = app;
